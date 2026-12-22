#!/usr/bin/env python3
"""CI install smoke — BabelOS ISO kurulumunun uçtan uca doğrulaması.

Aşamalar:
  1) OVMF (UEFI) + ISO ile canlı boot → login:   (UEFI canlı önyükleme)
  1b) Servis smoke: portlar, NetworkManager/Bluetooth ve PipeWire paket/üniteleri
  1c) Canlı oturum: babel otomatik girişi, babeld kullanıcı hizmeti + belirteç,
      Hyprland Lua ayarının gerçek Hyprland ile doğrulanması
  2) BABELOS_ALLOW_INSTALL=1 babel-install /dev/vda (minimal mod) → [8/8] tamam
  3) poweroff → ISO'suz aynı diski EFI ile boot → login: (kurulan sistem)

Seri konsol yazılan komutu geri yazdığı için sonuç işaretleri komutta
bölünmüş yazılır (PORT''SMOKE-OK): yalnız gerçek çıktı eşleşir.

QEMU serial çıktısı log erişimi kısıtlı CI ortamında olduğu için hata
durumunda doğrudan ::error annotation'ına gömülür (boot-smoke deseni).
"""
from __future__ import annotations

import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time

LOGIN_TIMEOUT = 900       # TCG: OVMF + systemd açılışı
PROMPT_TIMEOUT = 180      # canlı root prompt
INSTALL_TIMEOUT = 2400    # TCG minimal pacstrap + bootctl
POWEROFF_TIMEOUT = 180
EFI_LOGIN_TIMEOUT = 600   # kurulan diskten EFI boot


def find_ovmf() -> tuple[str, str | None]:
    candidates = [
        ("/usr/share/OVMF/OVMF_CODE_4M.fd", "/usr/share/OVMF/OVMF_VARS_4M.fd"),
        ("/usr/share/OVMF/OVMF_CODE.fd", "/usr/share/OVMF/OVMF_VARS.fd"),
        ("/usr/share/edk2/x64/OVMF_CODE.4m.fd", "/usr/share/edk2/x64/OVMF_VARS.4m.fd"),
        ("/usr/share/ovmf/OVMF.fd", None),
    ]
    for code, vars_fd in candidates:
        if os.path.exists(code):
            return code, vars_fd
    raise SystemExit("OVMF bulunamadı (apt install ovmf)")


ANSI = re.compile(r"\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1bP[^\x1b]*\x1b\\|\x1b.")


class Vm:
    def __init__(self, args: list[str]):
        kvc: list[str] = []
        if os.access("/dev/kvm", os.W_OK):
            kvc = ["-enable-kvm", "-cpu", "host"]
        cmd = [
            "qemu-system-x86_64", *kvc, "-m", "2048",
            "-display", "none", "-serial", "stdio", "-no-reboot",
            "-nic", "user,model=e1000",
            "-smp", "2",
            *args,
        ]
        print("+", " ".join(cmd), flush=True)
        self.p = subprocess.Popen(
            cmd, stdin=subprocess.PIPE,
            stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
        )
        self.buf = bytearray()
        self.pos = 0
        self.failures: list[str] = []
        self._stop = threading.Event()
        threading.Thread(target=self._reader, daemon=True).start()

    def _reader(self) -> None:
        while not self._stop.is_set():
            # read1: eldeki baytlar hemen gelir (read() 4096 bayt dolmadan dönmez).
            chunk = self.p.stdout.read1(4096)
            if not chunk:
                break
            self.buf.extend(chunk)

    def dump(self, msg: str, since: int = 0, level: str = "error") -> None:
        # GitHub bir açıklamayı 4 KB'de keser: seri çıktının sonu parçalara bölünür.
        text = ANSI.sub("", bytes(self.buf[max(since, len(self.buf) - 40000):]).decode("utf-8", "replace"))
        text = "".join(ch for ch in text if ch.isprintable() or ch == "\n")
        parts = [text[-10500:][i:i + 3500] for i in range(0, len(text[-10500:]), 3500)] or [""]  # adım başına en çok 10 açıklama
        for number, part in enumerate(parts, 1):
            escaped = part.replace("%", "%25").replace("\r", "").replace("\n", "%0A")
            print(f"::{level} title=install-smoke {number}/{len(parts)}::{msg}%0A{escaped}", flush=True)

    def expect(self, pattern: bytes, timeout: int, label: str = "", from_start: bool = False) -> bytes:
        """Son eşleşmeden sonraki çıktıda (from_start: tüm çıktıda) deseni bekler."""
        rx = re.compile(pattern, re.S)
        deadline = time.time() + timeout
        while True:
            exited = self.p.poll() is not None
            if exited:
                time.sleep(1)  # okuyucu kalan baytları alsın
            match = rx.search(bytes(self.buf), 0 if from_start else self.pos)
            if match:
                if not from_start:
                    self.pos = match.end()
                print(f"[ok] {label or pattern!r}", flush=True)
                return match.group(0)
            if exited or time.time() >= deadline:
                break
            time.sleep(1)
        self.fail(f"beklenen çıktı yok: {label or pattern!r} (timeout={timeout}s)")

    def check(self, command: str, marker: str, timeout: int, label: str, diagnose: str = "",
              advisory: bool = False) -> None:
        """Komutu koşar; çıkış durumu 0 değilse smoke başarısız olur.

        diagnose verilirse hata kaydedilir, tanı çıktısı basılır ve sonraki
        (yıkıcı olmayan) denetimler de koşulur; smoke sonunda yine başarısız olur.
        advisory: sonuç yalnız bildirilir (notice/warning); smoke'u düşürmez.
        """
        head, tail = marker[:4], marker[4:]
        self.send(f"{command} && echo {head}''{tail}-OK || echo {head}''{tail}-FAIL\n".encode())
        result = self.expect(rf"{marker}-(OK|FAIL)".encode(), timeout, label)
        if not result.endswith(b"FAIL"):
            if advisory:
                print(f"::notice title=install-smoke::{label}: geçti", flush=True)
            return
        if not diagnose:
            self.fail(f"{label} başarısız")
        start = len(self.buf)
        self.send(f"clear; {{ {diagnose}; }} 2>&1; echo TANI''-{marker}\n".encode())
        self.expect(rf"TANI-{marker}".encode(), 120, f"{label} tanısı")
        self.dump(f"{label} başarısız", since=start, level="warning" if advisory else "error")
        if not advisory:
            self.failures.append(label)

    def fail(self, msg: str):
        self.dump(msg)
        self.p.kill()
        raise SystemExit(1)

    def send(self, data: bytes) -> None:
        assert self.p.stdin is not None
        self.p.stdin.write(data)
        self.p.stdin.flush()

    def wait_exit(self, timeout: int) -> None:
        try:
            self.p.wait(timeout=timeout)
        except subprocess.TimeoutExpired:
            self.dump(f"QEMU {timeout}s içinde kapanmadı")
            self.p.kill()
            raise SystemExit(1)

    def kill(self) -> None:
        self._stop.set()
        if self.p.poll() is None:
            self.p.kill()


def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit("kullanım: install-smoke.py <iso>")
    iso = sys.argv[1]
    code_fd, vars_fd = find_ovmf()

    tmp = tempfile.mkdtemp(prefix="babelos-install-")
    disk = os.path.join(tmp, "target.qcow2")
    subprocess.run(["qemu-img", "create", "-f", "qcow2", disk, "8G"], check=True)

    def pflash_args() -> list[str]:
        if vars_fd is None:
            return ["-bios", code_fd]
        vars_copy = os.path.join(tmp, "VARS.fd")
        if not os.path.exists(vars_copy):
            shutil.copyfile(vars_fd, vars_copy)
        return [
            "-drive", f"if=pflash,format=raw,readonly=on,file={code_fd}",
            "-drive", f"if=pflash,format=raw,file={vars_copy}",
        ]

    # Aşama 1-2: UEFI canlı boot → root login → kurulum → poweroff
    print("[1/3] UEFI canlı boot + kurulum", flush=True)
    vm = Vm([
        *pflash_args(),
        "-cdrom", iso,
        "-drive", f"file={disk},format=qcow2,if=virtio",
    ])
    vm.expect(rb"login:", LOGIN_TIMEOUT, "canlı login prompt (UEFI)")
    vm.send(b"root\n")
    if vm.expect(rb"Password:|\]# ", PROMPT_TIMEOUT, "root girişi") == b"Password:":
        vm.send(b"\n")
        vm.expect(rb"\]# ", PROMPT_TIMEOUT, "root prompt")

    # Aşama 1b: canlı ISO'da ağ servisleri/portları ve donanım kullanıcı alanı
    # paket/ünitelerinin hazır oluşu. Gerçek aygıt bağlantısı doğrulanmaz
    # (bluetooth, aygıt yoksa koşul gereği başlamaz).
    # Güvenlik duvarını açılışın kendisi yüklemiş olmalı: nftables burada elle başlatılmaz
    # (oneshot birim; kuralları yükleyip "inactive" olur, bu yüzden kurallar denetlenir).
    vm.check(
        "systemctl start smb sshd NetworkManager bluetooth; "
        "ss -lnt | grep -q ':22 ' && ss -lnt | grep -q ':445 ' && "
        "systemctl is-enabled -q nftables && "
        "systemctl is-active -q NetworkManager && ! systemctl is-active -q systemd-networkd && "
        "{ systemctl is-active -q bluetooth || test ! -d /sys/class/bluetooth; } && "
        "nft list chain inet filter input | grep -q 'policy drop' && "
        "nft list chain inet filter input | grep -Fq 'tcp dport { 22, 445 } accept' && "
        "pacman -Q pipewire pipewire-alsa pipewire-pulse wireplumber alsa-utils >/dev/null && "
        "test -f /usr/lib/systemd/user/pipewire.socket && "
        "test -f /usr/lib/systemd/user/pipewire-pulse.socket && "
        "test -f /usr/lib/systemd/user/wireplumber.service",
        "PORTSMOKE", 180, "port smoke (sshd 22 + smbd 445 + nftables)",
        diagnose="systemctl is-active nftables smb sshd NetworkManager bluetooth systemd-networkd; ss -lnt; "
        "nft list chain inet filter input; pacman -Q pipewire pipewire-alsa pipewire-pulse wireplumber alsa-utils; "
        "systemctl --failed --no-pager --plain; journalctl -u smb -u sshd -u nftables -n 25 --no-pager -o cat",
    )

    # Aşama 1c: tty1 otomatik girişi babel oturumunu ve babeld'i başlatır.
    vm.check(
        "for i in $(seq 60); do test -s /run/user/1000/babeld.token && break; sleep 2; done; "
        "curl -fsS http://127.0.0.1:1777/health >/dev/null && "
        "test \"$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:1777/api/runtime/wine)\" = 401 && "
        "test \"$(runuser -u babel -- env XDG_RUNTIME_DIR=/run/user/1000 babel '2+2')\" = 4 && "
        "! pgrep -u root -f /opt/babel/babeld/babeld.py >/dev/null",
        "BABELD", 240, "babel oturumu + babeld belirteci",
        diagnose="loginctl --no-pager; ls -la /run/user/1000 /home/babel; "
        "systemctl --user -M babel@ status babeld --no-pager -n 20; pgrep -af babeld.py; curl -sS http://127.0.0.1:1777/health; echo; "
        "journalctl -b -n 30 --no-pager -o cat _UID=1000",
    )
    # Oturum açılışı kabuğu gerçekten başlatıyor mu. Uyarı düzeyinde: CI VM'inde GPU yok
    # ve görüntü zaten doğrulanamıyor.
    launcher = "app=file:///run/user/1000/babelos-launch.html"
    vm.check(
        f"for i in $(seq 60); do pgrep -u babel -f '{launcher}' >/dev/null && break; sleep 2; done; "
        f"sleep 10; pgrep -u babel -x Hyprland >/dev/null && pgrep -u babel -f '{launcher}' >/dev/null",
        "DESKTOP", 240, "Hyprland oturumu + web kabuğu süreci",
        diagnose="ps -u babel -o args --no-headers | cut -c1-160 | head -30; "
        "tail -n 40 /run/user/1000/hypr/*/hyprland.log; systemctl --failed --no-pager --plain",
        advisory=True,
    )
    vm.check(
        "runuser -u babel -- env XDG_RUNTIME_DIR=/run/user/1000 "
        "Hyprland --verify-config --config /etc/xdg/hypr/hyprland.lua",
        "HYPRCFG", 180, "Hyprland Lua ayarı",
        diagnose="runuser -u babel -- env XDG_RUNTIME_DIR=/run/user/1000 "
        "Hyprland --verify-config --config /etc/xdg/hypr/hyprland.lua 2>&1 | tail -30; Hyprland --version | head -3",
    )

    vm.check(
        "BABELOS_ALLOW_INSTALL=1 BABELOS_CONFIRM_DISK=/dev/vda BABELOS_PASSWORD=ci-smoke-only "
        "BABELOS_MINIMAL=1 BABELOS_GUARD_SMOKE=1 BABELOS_INSTALL_DELAY=0 babel-install /dev/vda",
        "INSTALL", INSTALL_TIMEOUT, "babel-install",
    )

    # Turn the minimal installer result into a disposable ClamAV-enabled target.
    # This exercises the installed OS's first-boot network + freshclam path,
    # without adding ClamAV to the production ISO's default install smoke.
    print("[2b/3] kurulu hedefe ClamAV ve ilk-açılış imza testi ekleniyor", flush=True)
    vm.send(
        b"systemctl start NetworkManager 2>/dev/null || true; "
        b"nmcli device connect enp0s3 >/dev/null 2>&1 || true\n"
        b"cat > /tmp/guard-setup.sh <<'SETUP'\n"
        b"set -euxo pipefail\n"
        b"mount /dev/vda2 /mnt\n"
        b"mount /dev/vda1 /mnt/boot\n"
        b"test -x /mnt/usr/local/bin/babel-guard\n"
        b"test -f /mnt/etc/systemd/system/babel-guard-update.service\n"
        b"test -f /mnt/etc/systemd/system/babel-guard-update.timer\n"
        b"install -Dm644 /dev/stdin /mnt/etc/systemd/system/babel-guard-update.timer.d/install-smoke.conf <<'TIMER'\n"
        b"[Timer]\nOnBootSec=30s\nRandomizedDelaySec=0\nTIMER\n"
        b"cat > /mnt/etc/systemd/system/babel-guard-install-smoke.service <<'UNIT'\n"
        b"[Unit]\nDescription=CI check for first Babel Guard signature update\nAfter=network-online.target babel-guard-update.service\nWants=network-online.target\nRequires=babel-guard-update.service\n\n"
        b"[Service]\nType=oneshot\nExecStart=/usr/local/bin/babel-guard status\nExecStart=/usr/local/bin/babel-guard self-test\nExecStartPost=/usr/bin/bash -c 'echo BABEL-GUARD-INSTALL-SMOKE-OK > /dev/ttyS0'\n\n"
        b"[Install]\nWantedBy=multi-user.target\nUNIT\n"
        b"install -Dm600 /dev/stdin /mnt/etc/NetworkManager/system-connections/ci-wired.nmconnection <<'NET'\n"
        b"[connection]\nid=ci-wired\ntype=ethernet\ninterface-name=enp0s3\nautoconnect=true\n\n[ipv4]\nmethod=auto\n\n[ipv6]\nmethod=auto\nNET\n"
        b"sed -i '/^options / s/$/ console=tty0 console=ttyS0,115200/' /mnt/boot/loader/entries/babel.conf\n"
        b"grep -q 'console=ttyS0' /mnt/boot/loader/entries/babel.conf\n"
        b"systemctl --root=/mnt enable NetworkManager NetworkManager-wait-online babel-guard-update.timer babel-guard-install-smoke.service\n"
        b"umount -R /mnt\n"
        b"SETUP\n"
    )
    vm.check("bash /tmp/guard-setup.sh", "GUARDSETUP", INSTALL_TIMEOUT, "kurulu hedef ClamAV smoke hazırlığı")
    vm.send(b"poweroff\n")
    vm.wait_exit(POWEROFF_TIMEOUT)
    vm.kill()

    # Aşama 3: ISO'suz, kurulan diskten EFI boot → login
    print("[3/3] kurulan diskten EFI boot", flush=True)
    vm2 = Vm([
        *pflash_args(),
        "-drive", f"file={disk},format=qcow2,if=virtio",
    ])
    try:
        vm2.expect(rb"BABEL-GUARD-INSTALL-SMOKE-OK", EFI_LOGIN_TIMEOUT, "kurulu sistemde ilk imza güncellemesi + EICAR self-test")
        vm2.expect(rb"login:", 60, "kurulu sistem login prompt", from_start=True)
    finally:
        vm2.kill()
    if vm.failures:
        print(f"::error title=install-smoke::canlı ortam denetimleri başarısız: {', '.join(vm.failures)}", flush=True)
        raise SystemExit(1)
    print("[OK] install smoke: UEFI canlı + kurulum + EFI disk boot", flush=True)


if __name__ == "__main__":
    main()
