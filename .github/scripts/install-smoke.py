#!/usr/bin/env python3
"""CI install smoke — BabelOS ISO kurulumunun uçtan uca doğrulaması.

Aşamalar:
  1) OVMF (UEFI) + ISO ile canlı boot → login:   (UEFI canlı önyükleme)
  1b) Servis smoke: portlar, NetworkManager/Bluetooth ve PipeWire paket/üniteleri
  2) BABELOS_ALLOW_INSTALL=1 babel-install /dev/vda (minimal mod) → [8/8] tamam
  3) poweroff → ISO'suz aynı diski EFI ile boot → login: (kurulan sistem)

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


class Vm:
    def __init__(self, args: list[str]):
        kvc: list[str] = []
        if os.access("/dev/kvm", os.W_OK):
            kvc = ["-enable-kvm", "-cpu", "host"]
        cmd = [
            "qemu-system-x86_64", *kvc, "-m", "2048",
            "-display", "none", "-serial", "stdio", "-no-reboot",
            *args,
        ]
        print("+", " ".join(cmd), flush=True)
        self.p = subprocess.Popen(
            cmd, stdin=subprocess.PIPE,
            stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
        )
        self.buf = bytearray()
        self._stop = threading.Event()
        threading.Thread(target=self._reader, daemon=True).start()

    def _reader(self) -> None:
        while not self._stop.is_set():
            chunk = self.p.stdout.read(4096)
            if not chunk:
                break
            self.buf.extend(chunk)

    def dump(self, msg: str) -> None:
        tail = bytes(self.buf[-20000:]).decode("utf-8", "replace")
        line = "".join(ch if (ch.isprintable() or ch in "\n\t") else "·" for ch in tail)
        line = line.replace("\n", "|")
        print(f"::error title=install-smoke::{msg} | serial: {line}", flush=True)

    def expect(self, pattern: bytes, timeout: int, label: str = "") -> None:
        rx = re.compile(pattern, re.S)
        deadline = time.time() + timeout
        while time.time() < deadline:
            if rx.search(self.buf.decode("utf-8", "replace")):
                print(f"[ok] {label or pattern!r}", flush=True)
                return
            if self.p.poll() is not None:
                break
            time.sleep(1)
        self.dump(f"beklenen çıktı yok: {label or pattern!r} (timeout={timeout}s)")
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
    vm.expect(rb"~ #", PROMPT_TIMEOUT, "root prompt")

    # Aşama 1b: canlı ISO'da ağ servisleri/portları ve donanım kullanıcı alanı
    # paket/ünitelerinin hazır oluşu. Gerçek aygıt bağlantısı doğrulanmaz.
    vm.send(
        b"systemctl start nftables smbd sshd NetworkManager bluetooth; "
        b"ss -lnt | grep -q ':22 ' && ss -lnt | grep -q ':445 ' && "
        b"systemctl is-active -q nftables && systemctl is-active -q NetworkManager && "
        b"systemctl is-active -q bluetooth && "
        b"nft list chain inet filter input | grep -q 'policy drop' && "
        b"nft list chain inet filter input | grep -Fq 'tcp dport { 22, 445 } accept' && "
        b"pacman -Q pipewire pipewire-alsa pipewire-pulse wireplumber alsa-utils >/dev/null && "
        b"test -f /usr/lib/systemd/user/pipewire.socket && "
        b"test -f /usr/lib/systemd/user/pipewire-pulse.socket && "
        b"test -f /usr/lib/systemd/user/wireplumber.service && echo PORTSMOKE-OK\n"
    )
    vm.expect(rb"PORTSMOKE-OK", 180, "port smoke (sshd 22 + smbd 445 + nftables)")

    vm.send(
        b"BABELOS_ALLOW_INSTALL=1 BABELOS_CONFIRM_DISK=/dev/vda "
        b"BABELOS_MINIMAL=1 BABELOS_INSTALL_DELAY=0 babel-install /dev/vda\n"
    )
    vm.expect(rb"\[8/8\] tamam", INSTALL_TIMEOUT, "kurulum [8/8] tamam")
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
        vm2.expect(rb"login:", EFI_LOGIN_TIMEOUT, "kurulu sistem login prompt")
    finally:
        vm2.kill()
    print("[OK] install smoke: UEFI canlı + kurulum + EFI disk boot", flush=True)


if __name__ == "__main__":
    main()
