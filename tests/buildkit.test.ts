import test from "node:test";
import assert from "node:assert/strict";
import { buildKit } from "../src/os/buildkit";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, chmodSync, rmSync, mkdirSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

test("experimental installer is disabled before any disk operation", () => {
  const installer = buildKit().find(file => file.path.endsWith("/babel-install"));
  assert.ok(installer);
  const guard = installer.content.indexOf("exit 1");
  assert.ok(guard > 0 && guard < installer.content.indexOf("sgdisk --zap-all"));
  assert.match(installer.content, /devre dışı/);
  const run = spawnSync("bash", ["-c", installer.content, "babel-install", "/dev/null"], {
    encoding: "utf8",
    env: { ...process.env, BABELOS_ALLOW_INSTALL: "", BABELOS_CONFIRM_DISK: "/dev/null" },
  });
  assert.equal(run.status, 1, run.stderr);
  assert.match(run.stderr, /Deneysel kurulum devre dışı/);
  assert.doesNotMatch(run.stdout + run.stderr, /sgdisk|mkfs|pacstrap/);
});

test("experimental installer validates full disk and exact target confirmation before erase", () => {
  const installer = buildKit().find(file => file.path.endsWith("/babel-install"));
  assert.ok(installer);
  const script = installer.content;
  for (const marker of [
    '[[ "$EUID" -eq 0 ]] ||',
    '[[ "$DISK" == /dev/* && -b "$DISK" ]] ||',
    '[[ "$DEVICE_TYPE" == "disk" ]] ||',
    '[[ "${BABELOS_CONFIRM_DISK:-}" == "$DISK" ]] ||',
  ]) {
    const guard = script.indexOf(marker);
    assert.ok(guard >= 0 && guard < script.indexOf("sgdisk --zap-all"), `missing/precedes erase: ${marker}`);
  }
  assert.ok(script.indexOf("MOUNTPOINTS=") < script.indexOf("sgdisk --zap-all"), "mounted-target check must precede erase");
});

test("Arch update helper is generated, syntax-valid, and refuses partial or Kali updates", () => {
  const files = buildKit();
  const helper = files.find(file => file.path === "babelos-profile/airootfs/usr/local/bin/babelos-update");
  const profile = files.find(file => file.path.endsWith("/profiledef.sh"));
  assert.ok(helper);
  assert.ok(profile?.content.includes('["/usr/local/bin/babelos-update"]="root:root:755"'));
  const syntax = spawnSync("bash", ["-n"], { input: helper.content, encoding: "utf8" });
  assert.equal(syntax.status, 0, syntax.stderr);
  assert.match(helper.content, /pacman -Syu/);
  assert.doesNotMatch(helper.content, /pacman -Sy(?:\\s|$)/);
  assert.match(helper.content, /Kali repositories are configured/);
  assert.match(helper.content, /No configured Snapper root snapshot/);
});

test("Arch updater check fails closed for Kali repos and missing package signature enforcement", () => {
  const helper = buildKit().find(file => file.path === "babelos-profile/airootfs/usr/local/bin/babelos-update");
  assert.ok(helper);
  const dir = mkdtempSync(join(tmpdir(), "babelos-update-check-"));
  try {
    const bin = join(dir, "bin");
    const config = join(dir, "pacman.conf");
    const script = join(dir, "babelos-update");
    const pacmanLog = join(dir, "pacman.log");
    const shellLog = ["#!/usr/bin/env bash", 'echo "$*" >> "$PACMAN_LOG"'].join("\n") + "\n";
    mkdirSync(bin);
    writeFileSync(config, `[options]
SigLevel = Required DatabaseOptional
`);
    writeFileSync(script, helper.content.replaceAll("/etc/pacman.conf", config));
    chmodSync(script, 0o755);
    writeFileSync(join(bin, "pacman"), shellLog);
    const pacmanConfStub = [
      "#!/usr/bin/env bash",
      'case "$1" in',
      '  --repo-list) echo "${FAKE_REPOS:-core extra}" ;;',
      '  SigLevel) echo "${FAKE_SIGLEVEL:-Required DatabaseOptional}" ;;',
      "esac",
    ].join("\n") + "\n";
    writeFileSync(join(bin, "pacman-conf"), pacmanConfStub);
    chmodSync(join(bin, "pacman"), 0o755);
    chmodSync(join(bin, "pacman-conf"), 0o755);
    const runCheck = (extra: NodeJS.ProcessEnv = {}) => {
      rmSync(pacmanLog, { force: true });
      return spawnSync("bash", [script, "check"], {
        encoding: "utf8",
        env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, PACMAN_LOG: pacmanLog, ...extra },
      });
    };

    const good = runCheck();
    assert.equal(good.status, 0, good.stderr);
    assert.match(good.stdout, /Signed configured Arch repositories only/);
    // checkupdates yoksa yalnız pacman -Qu sorgusu olur; kurulum/DB yenileme asla.
    const ops = existsSync(pacmanLog) ? readFileSync(pacmanLog, "utf8") : "";
    assert.doesNotMatch(ops, /-Sy|-Su\b|-S\s/, "check must not refresh/install packages");
    assert.doesNotMatch(ops, /(^|\s)-R(\s|$)/, "check must not remove packages");

    const kali = runCheck({ FAKE_REPOS: "core extra kali-rolling" });
    assert.notEqual(kali.status, 0);
    assert.match(kali.stderr, /Kali repositories are configured/);
    assert.equal(existsSync(pacmanLog), false);

    const unsigned = runCheck({ FAKE_SIGLEVEL: "Never" });
    assert.notEqual(unsigned.status, 0);
    assert.match(unsigned.stderr, /package signature verification is not required/);
    assert.equal(existsSync(pacmanLog), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("ISO provides and starts a local PipeWire audio stack plus Bluetooth", () => {
  const files = buildKit();
  const packages = files.find(file => file.path.endsWith("/packages.x86_64"))?.content ?? "";
  const install = files.find(file => file.path.endsWith("/babel-install"))?.content ?? "";
  const hypr = files.find(file => file.path === "shell/hyprland.lua")?.content ?? "";
  const build = files.find(file => file.path === "build.sh")?.content ?? "";
  for (const pkg of ["pipewire", "pipewire-alsa", "pipewire-pulse", "wireplumber", "alsa-utils", "bluez", "bluez-utils"]) {
    assert.match(packages, new RegExp(`^${pkg}$`, "m"), `live ISO missing ${pkg}`);
    assert.ok(install.includes(pkg), `installed system missing ${pkg}`);
  }
  assert.match(hypr, /systemctl --user start pipewire\.socket pipewire-pulse\.socket wireplumber\.service/);
  // Ağ servisleri sistem düzeyinde etkin (canlı: build.sh, kurulu: babel-install).
  assert.match(build, /bluetooth\.target\.wants\/bluetooth\.service/);
  assert.match(install, /^  systemctl --root=\/mnt enable NetworkManager bluetooth nftables sshd smb ollama systemd-timesyncd$/m);
});

test("Babel Guard is included, updates official signatures on a timer and scans only explicit paths", () => {
  const files = buildKit();
  const packages = files.find(file => file.path.endsWith("/packages.x86_64"))?.content ?? "";
  const install = files.find(file => file.path.endsWith("/babel-install"))?.content ?? "";
  const scanner = files.find(file => file.path.endsWith("/babel-guard"))?.content ?? "";
  const service = files.find(file => file.path.endsWith("/babel-guard-update.service"))?.content ?? "";
  const timer = files.find(file => file.path.endsWith("/babel-guard-update.timer"))?.content ?? "";
  assert.match(packages, /^clamav$/m);
  assert.match(install, /clamav/);
  assert.match(install, /BABELOS_GUARD_SMOKE/);
  assert.match(install, /systemctl --root=\/mnt enable babel-guard-update.timer/);
  assert.match(service, /freshclam/);
  assert.match(timer, /OnUnitActiveSec=24h/);
  assert.match(scanner, /clamscan --recursive --infected/);
  assert.match(scanner, /Refusing a full-root scan/);
  assert.match(scanner, /age > 604800/);
  assert.match(scanner, /self-test/);
  assert.match(scanner, /EICAR-STANDARD-ANTIVIRUS-TEST-FILE/);
  assert.match(scanner, /--alert-exceeds-max/);
  assert.doesNotMatch(scanner, /--remove|--move/);
  // On-access/fanotify is intentionally not installed or enabled without a separate tested threat model.
  assert.equal(files.some(file => /clamonacc|fanotify/i.test(`${file.path}\n${file.content}`)), false, "on-access scanning must not be installed or enabled without a separate validated design");
  const extracted = buildKit().find(file => file.path.endsWith("/babel-guard"))?.content ?? "";
  assert.match(extracted, /X5O!P%@AP\[4\\PZX54/);
});

test("babel-hwreport covers platform devices privately and reports write failures honestly", () => {
  const report = buildKit().find(file => file.path.endsWith("/babel-hwreport"));
  assert.ok(report);
  assert.match(report.content, /umask 077/);
  for (const section of ["Firmware ve güvenli önyükleme", "Ağ ve Wi-Fi", "Bluetooth", "Ses aygıtları", "Güç ve pil", "Ekranlar"]) {
    assert.ok(report.content.includes(section), `missing hardware report section: ${section}`);
  }
  assert.doesNotMatch(report.content, /Serial Number/);
  assert.match(report.content, /Donanım raporu dosyaya yazılamadı/);
  assert.doesNotMatch(report.content, /modprobe|pacman -S|systemctl enable/);
});

test("buildkit: hyprland.lua ayarlardaki klavye düzenini kullanır", () => {
  const conf = (k: string) => buildKit(k).find(f => f.path === "shell/hyprland.lua")?.content ?? "";
  assert.ok(conf("de").includes('kb_layout = "de",'));
  assert.ok(conf("tr").includes('kb_layout = "tr",'));
  assert.ok(!conf("de").includes('kb_layout = "tr"'));
  // Lua'ya kod enjekte edilemez.
  assert.ok(conf('de" } os.execute("id") --').includes('kb_layout = "tr",'));
});

/** babel-install'ı gerçek disk olmadan koşar: aygıt araçları kayıt tutan taklitlerdir,
    /mnt geçici dizine, root ve blok aygıtı denetimleri serbest bırakılmıştır. */
function dryRunInstall(disk: string, env: Record<string, string> = {}, args: string[] = []) {
  const tmp = mkdtempSync(join(tmpdir(), "babel-install-"));
  const bin = join(tmp, "bin");
  const target = join(tmp, "mnt");
  const log = join(tmp, "log");
  mkdirSync(bin);
  mkdirSync(target);
  const stub = (name: string, body = "") => {
    writeFileSync(join(bin, name), `#!/bin/bash\necho "${name} $*" >> "${log}"\n${body}\n`);
    chmodSync(join(bin, name), 0o755);
  };
  for (const name of ["sgdisk", "mkfs.fat", "mkfs.ext4", "mount", "umount", "udevadm", "cp", "systemctl", "nm-online"]) stub(name);
  stub("lsblk", `case "$*" in *TYPE*) echo disk ;; esac`);
  stub("blkid", "echo 1111-2222");
  // pacman 7 indirmeyi 'alpm' kullanıcısıyla yapar (DownloadUser): --dbpath diğerlerine açık olmalı.
  stub("pacman", `while [ $# -gt 0 ]; do [ "$1" = --dbpath ] && db="$2"; shift; done
[ -z "\${db:-}" ] || [ $(( 0$(stat -c %a "$db") & 1 )) -eq 1 ] || { echo "core.db.part: Permission denied" >&2; exit 1; }
[ "\${FAIL_SYNC:-}" = 1 ] && exit 1 || exit 0`);
  stub("pacstrap", `mkdir -p "$2/etc"`);
  stub("genfstab", "echo '# fstab'");
  stub("arch-chroot", `case "$*" in *chpasswd) cat >> "${log}" ;; esac`);
  stub("install", `if [ "$2" = /dev/stdin ]; then mkdir -p "$(dirname "$3")"; cat > "$3"; fi`);
  const script = buildKit().find((f) => f.path.endsWith("/babel-install"))!.content
    .replace('[[ "$EUID" -eq 0 ]] ||', "true ||")
    .replace('-b "$DISK"', '-n "$DISK"')
    .replaceAll("/mnt", target);
  const run = spawnSync("bash", ["-c", script, "babel-install", disk, ...args], {
    encoding: "utf8",
    env: {
      ...process.env, PATH: `${bin}:${process.env.PATH}`, BABELOS_ALLOW_INSTALL: "1", BABELOS_CONFIRM_DISK: disk,
      BABELOS_INSTALL_DELAY: "0", BABELOS_PASSWORD: "parola", BABELOS_MINIMAL: "", ...env,
    },
  });
  const read = (path: string) => (existsSync(path) ? readFileSync(path, "utf8") : "");
  const result = {
    run, calls: read(log),
    entry: read(join(target, "boot/loader/entries/babel.conf")),
    sudoers: read(join(target, "etc/sudoers.d/10-wheel")),
  };
  rmSync(tmp, { recursive: true, force: true });
  return result;
}

const posixShell = process.platform !== "win32";

test("installer dry run: repository check precedes erase; user, boot and services are set up", { skip: !posixShell }, () => {
  const { run, calls, entry, sudoers } = dryRunInstall("/dev/nvme0n1");
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /\[8\/8\] tamam/);
  const at = (text: string) => { const i = calls.indexOf(text); assert.ok(i >= 0, `çağrı yok: ${text}\n${calls}`); return i; };
  assert.ok(at("pacman -Sy --dbpath") < at("sgdisk --zap-all /dev/nvme0n1"));
  at("mkfs.fat -F32 /dev/nvme0n1p1");
  at("mkfs.ext4 -F /dev/nvme0n1p2");
  assert.match(calls, /^mount --mkdir -o fmask=0077,dmask=0077 \/dev\/nvme0n1p1 .*\/boot$/m);
  const pacstrap = calls.split("\n").find((line) => line.startsWith("pacstrap -K "))?.split(" ") ?? [];
  for (const pkg of ["base", "linux-firmware", "hyprland", "udisks2", "polkit-gnome", "nftables"]) {
    assert.ok(pacstrap.includes(pkg), `pacstrap: ${pkg} yok`);
  }
  assert.doesNotMatch(calls, /^pacstrap .*(nvidia|--noconfirm)/m);
  assert.match(calls, /^arch-chroot .* useradd --create-home --groups wheel --shell \/bin\/bash babel$/m);
  assert.match(calls, /^babel:parola$/m);
  assert.match(calls, /^systemctl --root=.* --global enable babeld\.service$/m);
  assert.match(entry, /linux {3}\/vmlinuz-linux/);
  assert.match(entry, /options root=UUID=1111-2222 rw/);
  assert.equal(sudoers, "%wheel ALL=(ALL:ALL) ALL\n");
});

test("installer dry run: unreachable repositories leave the disk untouched", { skip: !posixShell }, () => {
  const { run, calls } = dryRunInstall("/dev/sda", { FAIL_SYNC: "1" });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /disk değiştirilmedi/);
  assert.doesNotMatch(calls, /^(sgdisk|mkfs|mount|pacstrap)/m);
});

test("installer dry run: sdX partition names; --nvidia selects the open kernel modules", { skip: !posixShell }, () => {
  const { run, calls } = dryRunInstall("/dev/sda", {}, ["--nvidia"]);
  assert.equal(run.status, 0, run.stderr);
  assert.match(calls, /^mkfs\.ext4 -F \/dev\/sda2$/m);
  assert.match(calls, /^pacstrap -K .* nvidia-open nvidia-utils$/m);
  const unknown = dryRunInstall("/dev/sda", {}, ["--zfs"]);
  assert.equal(unknown.run.status, 1);
  assert.equal(unknown.calls, "", "bilinmeyen seçenekte hiçbir araç çalışmamalı");
});
