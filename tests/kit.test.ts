import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildKit } from "../src/os/buildkit";

/* ISO derleme kiti doğrulaması — her PR koşar (Layer 1).
   archiso derlemesi workflow_dispatch ile ayrı işte koşar (Layer 2/3). */

const kit = buildKit();
const paths = kit.map((f) => f.path);
const hasBash = spawnSync("bash", ["--version"], { stdio: "ignore" }).status === 0;

test("kit: tüm dosyalar dolu ve zorunlu profil yapısı yerinde", () => {
  assert.ok(kit.length >= 15, `kit dosyası az: ${kit.length}`);
  for (const f of kit) assert.ok(f.content.trim().length > 0, `boş dosya: ${f.path}`);
  for (const required of [
    "babelos-profile/profiledef.sh",
    "babelos-profile/pacman.conf",
    "babelos-profile/packages.x86_64",
    "babelos-profile/syslinux/syslinux.cfg",
    "babelos-profile/efiboot/loader/loader.conf",
    "babelos-profile/efiboot/loader/entries/babelos.conf",
    "babelos-profile/airootfs/etc/systemd/user/babeld.service",
    "babelos-profile/airootfs/usr/local/bin/babel-shell",
    "shell/hyprland.lua",
    "babelos-profile/airootfs/usr/local/bin/babel",
    "babelos-profile/airootfs/usr/local/bin/babel-install",
    "babelos-profile/airootfs/usr/local/bin/babel-wine",
    "babelos-profile/airootfs/usr/local/bin/babel-diagnose",
    "babelos-profile/airootfs/usr/local/bin/babel-runtime-android",
    "babelos-profile/airootfs/usr/local/libexec/babelos-wine-install",
    "build.sh",
    "Makefile",
    "babeld/babeld.py",
  ]) {
    assert.ok(paths.includes(required), `eksik kit dosyası: ${required}`);
  }
});

test("kit: kabuk dosyaları bash -n ile sözdizimsel doğrulamadan geçer", { skip: !hasBash }, () => {
  const shells = kit.filter((f) => f.path.endsWith(".sh") || f.path.endsWith("/babel") || f.path.endsWith("/babel-shell") || f.path.endsWith("/babel-install") || f.path.endsWith("/babel-wine") || f.path.endsWith("/babel-runtime-wine") || f.path.endsWith("/babel-runtime-android") || f.path.endsWith("/babelos-wine-install") || f.path.endsWith("/babel-diagnose"));
  assert.ok(shells.length >= 4, `kabuk dosyası az: ${shells.length}`);
  const tmp = mkdtempSync(join(tmpdir(), "kit-test-"));
  try {
    for (const f of shells) {
      const p = join(tmp, f.path.replace(/[\\/]/g, "_"));
      writeFileSync(p, f.content);
      const r = spawnSync("bash", ["-n", p], { encoding: "utf8" });
      assert.equal(r.status, 0, `${f.path} bash -n başarısız:\n${r.stderr}`);
      if (f.path.endsWith("build.sh")) {
        // Eski hatalı guard: 'archiso' komutu yok (paket mkarchiso sunar) — her koşulda düşerdi.
        assert.doesNotMatch(f.content, /command -v archiso( |\n|$)/, "build.sh: yanlış 'archiso' guard'ı geri geldi");
        assert.match(f.content, /command -v mkarchiso/, "build.sh: mkarchiso guard'ı yok");
      }
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("ISO install smoke checks live network, Bluetooth and audio package/service readiness", () => {
  const smoke = readFileSync(join(process.cwd(), ".github/scripts/install-smoke.py"), "utf8");
  for (const expected of [
    "systemctl start smb sshd NetworkManager bluetooth",
    "systemctl is-active -q NetworkManager",
    "systemctl is-active -q bluetooth",
    "nft list chain inet filter input | grep -q 'policy drop'",
    "grep -Fq 'tcp dport { 22, 445 } accept'",
    "pacman -Q pipewire pipewire-alsa pipewire-pulse wireplumber alsa-utils",
    "/usr/lib/systemd/user/pipewire.socket",
    "/usr/lib/systemd/user/pipewire-pulse.socket",
    "/usr/lib/systemd/user/wireplumber.service",
  ]) assert.ok(smoke.includes(expected), `install smoke missing hardware stack assertion: ${expected}`);
  assert.doesNotMatch(smoke, /systemctl start [^"]*nftables/, "güvenlik duvarını açılış yüklemeli");
});

test("Android runtime helper reports prerequisites and gates optional installation", () => {
  const helper = kit.find((f) => f.path.endsWith("/babel-runtime-android"));
  assert.ok(helper, "babel-runtime-android helper missing from generated ISO");
  assert.match(helper!.content, /status/);
  assert.match(helper!.content, /binder-device/);
  assert.match(helper!.content, /CONFIG_ANDROID_BINDER_IPC/);
  assert.match(helper!.content, /CONFIG_ANDROID_BINDERFS/);
  assert.match(helper!.content, /WAYLAND_DISPLAY/);
  assert.match(helper!.content, /command -v waydroid/);
  assert.match(helper!.content, /does not install packages, load modules/);
  assert.match(helper!.content, /pacman -Syu --needed waydroid lxc/);
  assert.match(helper!.content, /Refusing install: Kali repositories are configured/);
  assert.match(helper!.content, /signature verification is not required/);
  assert.match(helper!.content, /Continue\? \[y\/N\]/);
  assert.match(helper!.content, /snapper -c root create --type pre/);
  assert.match(helper!.content, /snapper -c root create --type post/);
  assert.match(helper!.content, /post snapshot creation failed/);
  assert.match(helper!.content, /babelos-update rollback/);
  assert.doesNotMatch(helper!.content, /modprobe|waydroid init|waydroid app install/);
  assert.doesNotMatch(helper!.content, /pacman -S(?!yu)/);
});

test("kit: paket listesi ve profil anahtarları tutarlı", () => {
  const pkgsFile = kit.find((f) => f.path.endsWith("packages.x86_64"));
  assert.ok(pkgsFile);
  const pkgs = pkgsFile.content
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));
  assert.ok(pkgs.length >= 20, `paket sayısı az: ${pkgs.length}`);
  assert.equal(new Set(pkgs).size, pkgs.length, "tekrar eden paket satırı");
  for (const p of pkgs) assert.match(p, /^[a-z0-9@._+-]+$/i, `geçersiz paket adı: ${p}`);
  assert.ok(pkgs.includes("base") && pkgs.includes("linux"), "temel paketler eksik");
  // mkarchiso bios.syslinux doğrulaması: syslinux paket listesinde olmalı.
  assert.ok(pkgs.includes("syslinux"), "syslinux paketi yok (mkarchiso düşer)");
  // initramfs'in archiso hook'u olmalı (yoksa boot root'u bulamaz → login gelmez).
  assert.ok(pkgs.includes("mkinitcpio-archiso"), "mkinitcpio-archiso yok (initramfs archiso hook'suz)");
  const archisoConf = kit.find((f) => f.path.endsWith("mkinitcpio.conf.d/archiso.conf"));
  assert.ok(archisoConf, "mkinitcpio.conf.d/archiso.conf yok");
  assert.match(archisoConf!.content, /HOOKS=\([^)]*\barchiso\b/, "HOOKS archiso hook'unu içermeli");
  // firstboot sihirbazı login'i blokluyordu → sessiz override + machine-id kurulumu.
  const firstboot = kit.find((f) => f.path.endsWith("etc/systemd/system/systemd-firstboot.service"));
  assert.ok(firstboot, "systemd-firstboot override'ı yok");
  assert.match(firstboot!.content, /systemd-machine-id-setup/, "firstboot override machine-id kurmalı");
  assert.doesNotMatch(firstboot!.content, /--prompt/, "firstboot override prompt içermemeli");
  assert.ok(kit.find((f) => f.path.endsWith("etc/hostname")), "etc/hostname yok");
  assert.ok(kit.find((f) => f.path.endsWith("etc/locale.conf")), "etc/locale.conf yok");

  const profiledef = kit.find((f) => f.path.endsWith("profiledef.sh"))!.content;
  assert.match(profiledef, /bootmodes=\('bios\.syslinux' 'uefi\.systemd-boot'\)/, "bootmodes BIOS + UEFI olmalı (install-smoke OVMF)");
  assert.match(profiledef, /pacman_conf="pacman\.conf"/);
  assert.match(profiledef, /file_permissions/, "profiledef file_permissions yok (execute bitleri)");
  assert.match(profiledef, /babel-hwreport/, "babel-hwreport execute izni yok");
  assert.match(profiledef, /babel-wine/, "babel-wine execute izni yok");
  assert.match(profiledef, /babel-runtime-android/, "Android runtime preflight execute izni yok");
  assert.match(profiledef, /babelos-wine-install/, "fixed privileged Wine helper execute izni yok");

  // babel-install: güvenlik kapağı + CI smoke yolu + EFI boot entry.
  const install = kit.find((f) => f.path.endsWith("/babel-install"))!.content;
  assert.match(install, /BABELOS_ALLOW_INSTALL/, "babel-install güvenlik kapağı (env anahtarı) yok");
  assert.match(install, /exit 1/, "babel-install kapağı exit 1 içermeli");
  assert.match(install, /BABELOS_MINIMAL/, "babel-install minimal (CI) modu yok");
  assert.match(install, /loader\/entries\/babel\.conf/, "EFI boot entry dosyası yazılmıyor — systemd-boot boot edemez");
  // pacstrap -i olmadan zaten etkileşimsizdir; "--noconfirm" seçeneğini kabul etmez.
  assert.match(install, /^pacstrap -K \/mnt \$PKGS$/m, "pacstrap çağrısı yok");
  assert.doesNotMatch(install, /pacstrap [^\n]*--noconfirm/);
  assert.match(install, /--nvidia/, "babel-install --nvidia (NVIDIA sürücü seçeneği) yok");
  assert.match(install, /babel-hwreport/, "babel-install --help donanım raporunu anmıyor");
  assert.match(install, /babelos-update\.timer/, "kurulum timer'ı kopyalamıyor/etkinleştirmiyor");

  // Donanım envanteri: rapor komutu + araç paketleri + execute izni.
  const hw = kit.find((f) => f.path === "babelos-profile/airootfs/usr/local/bin/babel-hwreport");
  assert.ok(hw, "babel-hwreport airootfs'te yok");
  assert.match(hw!.content, /lspci -k/, "rapor PCI sürücü bilgisi içermiyor");
  assert.match(hw!.content, /libinput list-devices/, "rapor dokunmatik/giriş aygıtlarını içermiyor");
  const packages = kit.find((f) => f.path === "babelos-profile/packages.x86_64")!.content;
  for (const pkg of ["pciutils", "usbutils", "hwinfo", "libinput", "bluez", "sof-firmware", "bubblewrap", "polkit", "polkit-gnome", "pacman-contrib"]) {
    assert.ok(packages.split("\n").includes(pkg), `packages.x86_64 ${pkg} paketi eksik`);
  }


  // Zamanlanmış güncelleme denetimi: timer + servis airootfs'te; check
  // checkupdates ile sayıp durum dosyası yazmalı (babelos-update check).
  const updSvc = kit.find((f) => f.path === "babelos-profile/airootfs/etc/systemd/system/babelos-update.service");
  assert.ok(updSvc, "babelos-update.service airootfs'te yok");
  assert.match(updSvc!.content, /ExecStart=\/usr\/local\/bin\/babelos-update check/, "zamanlanmış denetim check çalıştırmıyor");
  const updTimer = kit.find((f) => f.path === "babelos-profile/airootfs/etc/systemd/system/babelos-update.timer");
  assert.ok(updTimer, "babelos-update.timer airootfs'te yok");
  assert.match(updTimer!.content, /OnUnitActiveSec=24h/, "günlük denetimi yok");
  assert.match(updTimer!.content, /Persistent=true/, "kaçırılan denetim yakalanmıyor");
  const updTool = kit.find((f) => f.path.endsWith("/babelos-update"))!.content;
  assert.match(updTool, /checkupdates/, "check yenilenebilir paket sayısı saymıyor");
  assert.match(updTool, /update-check\.json/, "check durum dosyası yazmıyor");

  // Wayland kabuk kiosk yapısı: web kabuğu otomatik tam ekran açılmalı.
  // Hyprland ≥ 0.57 yalnız Lua yapılandırmasını okur (hyprland.conf yok sayılır).
  assert.ok(!paths.includes("shell/hyprland.conf"), "Hyprland artık hyprland.conf okumuyor");
  const hypr = kit.find((f) => f.path === "shell/hyprland.lua");
  assert.ok(hypr, "shell/hyprland.lua yok");
  assert.match(hypr!.content, /hl\.on\("hyprland\.start"/);
  assert.match(hypr!.content, /hl\.exec_cmd\("babel-shell --start-fullscreen [^"]*"\)/, "web kabuğu tam ekran açılmıyor");
  assert.doesNotMatch(hypr!.content, /exec_cmd\("[^"]*(babeld\.py|sudo|ollama serve)/, "babeld/ollama/ağ servisleri systemd'de, sudo yok");
  assert.match(hypr!.content, /touchdevice/, "dokunmatik ekran/tablet girişi (touchdevice) yok");
  assert.match(hypr!.content, /XDG_DATA_DIRS.*flatpak\/exports\/share/, "Flatpak desktop entries Wofi arama yoluna eklenmeli");

  const syslinux = kit.find((f) => f.path.endsWith("syslinux/syslinux.cfg"))!.content;
  assert.match(syslinux, /SERIAL 0 115200/, "serial konsol açık olmalı (boot smoke)");
  assert.match(syslinux, /console=ttyS0,115200/, "kernel cmdline serial vermeli");
  assert.match(syslinux, /archisobasedir=%INSTALL_DIR%/);
});

const file = (path: string) => kit.find((f) => f.path === path)?.content ?? "";
const airootfs = (path: string) => file(`babelos-profile/airootfs/${path}`);

test("kit: mkarchiso mod korumadığı için her komut ve gizli dosya file_permissions'ta", () => {
  const profiledef = file("babelos-profile/profiledef.sh");
  const commands = paths.filter((p) => /^babelos-profile\/airootfs\/usr\/local\/(bin|libexec)\//.test(p));
  assert.ok(commands.length >= 10);
  for (const p of commands) {
    const target = p.slice("babelos-profile/airootfs".length);
    assert.ok(profiledef.includes(`["${target}"]="root:root:755"`), `çalıştırma izni yok: ${target}`);
  }
  assert.match(profiledef, /\["\/etc\/shadow"\]="0:0:400"/);
  assert.match(profiledef, /\["\/etc\/sudoers\.d\/10-babelos-live"\]="0:0:440"/);
});

test("kit: canlı ISO girişten masaüstüne ulaşır; canlı ayrıcalıklar diske taşınmaz", () => {
  assert.match(airootfs("etc/sysusers.d/babelos-live.conf"), /^u babel 1000 /m);
  assert.match(airootfs("etc/systemd/system/getty@tty1.service.d/autologin.conf"), /--autologin babel/);
  const session = airootfs("etc/profile.d/babel-session.sh");
  assert.match(session, /\[ "\$\(id -u\)" -ne 0 \]/);
  assert.match(session, /\[ "\$\(tty\)" = \/dev\/tty1 \]/);
  assert.match(session, /start-hyprland \|\| /);
  assert.equal(airootfs("etc/shadow"), "root::14871::::::\n");
  // Canlı ortamda pacstrap: anahtarlık, yansılar ve kurulum araçları.
  assert.match(airootfs("etc/systemd/system/pacman-init.service"), /pacman-key --populate/);
  assert.match(airootfs("etc/pacman.d/hooks/uncomment-mirrors.hook"), /Server = https:/);
  const packages = file("babelos-profile/packages.x86_64").split("\n");
  for (const pkg of ["arch-install-scripts", "gptfdisk", "dosfstools", "udisks2"]) assert.ok(packages.includes(pkg), pkg);
  const build = file("build.sh");
  assert.match(build, /install -Dm644 shell\/hyprland\.lua "\$AIROOTFS\/etc\/xdg\/hypr\/hyprland\.lua"/);
  assert.match(build, /for unit in NetworkManager nftables sshd smb ollama; do/);
  assert.match(build, /link \.\.\/babeld\.service user\/default\.target\.wants\/babeld\.service/);
  const install = airootfs("usr/local/bin/babel-install");
  assert.doesNotMatch(install, /NOPASSWD|sudoers\.d\/10-babelos-live|autologin|sysusers/);
});

test("kit: güvenlik duvarı ICMPv6'yı uzantı başlıklarıyla da kabul eder; ağ yalnız NetworkManager'da", () => {
  const nft = airootfs("etc/nftables.conf");
  assert.match(nft, /^flush ruleset$/m, "yeniden yükleme kuralları çoğaltmamalı");
  assert.match(nft, /meta l4proto \{ icmp, icmpv6 \} accept/);
  assert.doesNotMatch(nft, /ip6 nexthdr/);
  assert.match(airootfs("etc/systemd/system-preset/00-babelos.preset"), /^disable systemd-networkd\*$/m);
  assert.match(airootfs("usr/local/bin/babel-install"), /etc\/systemd\/system-preset\/00-babelos\.preset/);
});

test("kit: kurucunun canlı ortamdan kopyaladığı her dosya ISO'da var", () => {
  const install = airootfs("usr/local/bin/babel-install");
  const tools = install.match(/for tool in ([^;]+); do\n\s*install -Dm755/)?.[1].trim().split(/\s+/) ?? [];
  const configs = install.match(/for config in ([\s\S]+?); do/)?.[1].replace(/\\\n/g, " ").trim().split(/\s+/) ?? [];
  const single = [...install.matchAll(/^install -Dm\d+ (\/usr\/\S+) "?\/mnt/gm)].map((m) => m[1].slice(1));
  assert.ok(tools.length >= 9 && configs.length >= 9 && single.length >= 1, "kopyalama listeleri okunamadı");
  // shell/hyprland.lua'yı build.sh airootfs'e kurar; diğerleri kit dosyasıdır.
  const built = [...file("build.sh").matchAll(/"\$AIROOTFS\/([^"]+)"/g)].map((m) => m[1]);
  for (const path of [...tools.map((tool) => `usr/local/bin/${tool}`), ...configs, ...single]) {
    assert.ok(paths.includes(`babelos-profile/airootfs/${path}`) || built.includes(path), `ISO'da yok: ${path}`);
  }
});

test("kit: babeld kullanıcı başına bir kez, kullanıcı hizmeti olarak başlar", () => {
  const unit = airootfs("etc/systemd/user/babeld.service");
  assert.match(unit, /ExecStart=\/usr\/bin\/python3 \/opt\/babel\/babeld\/babeld\.py --http 127\.0\.0\.1:1777/);
  assert.match(unit, /WantedBy=default\.target/);
  assert.match(unit, /^ConditionUser=!@system$/m, "root oturumu 1777 portunu kapmamalı");
  assert.doesNotMatch(unit, /^User=/m);
  assert.ok(!paths.includes("babelos-profile/airootfs/etc/systemd/system/babeld.service"));
});

test("babel-shell belirteci yalnız 0600 başlatma sayfasında taşır", { skip: !hasBash || process.platform === "win32" }, () => {
  const tmp = mkdtempSync(join(tmpdir(), "babel-shell-"));
  try {
    const script = join(tmp, "babel-shell");
    const args = join(tmp, "args");
    const browser = join(tmp, "browser");
    writeFileSync(script, airootfs("usr/local/bin/babel-shell"));
    writeFileSync(browser, `#!/bin/sh\nprintf '%s\\n' "$@" > "${args}"\n`, { mode: 0o755 });
    const token = "ab".repeat(32);
    writeFileSync(join(tmp, "babeld.token"), token);
    const env = { ...process.env, XDG_RUNTIME_DIR: tmp, BABEL_BROWSER: browser };
    delete env.BABELD_TOKEN_FILE;
    const run = spawnSync("bash", [script, "--start-fullscreen"], { encoding: "utf8", env });
    assert.equal(run.status, 0, run.stderr);
    const launch = join(tmp, "babelos-launch.html");
    assert.deepEqual(readFileSync(args, "utf8").trim().split("\n"), [
      `--app=file://${launch}`, "--ozone-platform-hint=auto", "--start-fullscreen",
    ]);
    assert.equal(statSync(launch).mode & 0o777, 0o600);
    assert.ok(readFileSync(launch, "utf8").includes(`location.replace("file:///opt/babel/web-demo/index.html#babeld-token=${token}")`));
    assert.ok(!readFileSync(args, "utf8").includes(token), "belirteç komut satırında görünmemeli");

    // Belirteç dosyası bozuksa kabuk yine açılır, belirteçsiz.
    writeFileSync(join(tmp, "babeld.token"), 'x"); alert(1)//');
    const bad = spawnSync("bash", [script], { encoding: "utf8", env });
    assert.equal(bad.status, 0, bad.stderr);
    assert.match(bad.stderr, /belirteci yok/);
    assert.match(readFileSync(args, "utf8"), /^--app=file:\/\/\/opt\/babel\/web-demo\/index\.html$/m);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("ISO CI: install smoke çıktıyı bloklamadan okur, yankıyı sonuç saymaz, hata yutmaz", () => {
  const smoke = readFileSync(join(process.cwd(), ".github/scripts/install-smoke.py"), "utf8");
  assert.match(smoke, /stdout\.read1\(/);
  assert.doesNotMatch(smoke, /stdout\.read\(/);
  assert.match(smoke, /echo \{head\}''\{tail\}-OK/);
  assert.doesNotMatch(smoke, /&& echo (PORTSMOKE|GUARD)/);
  const workflow = readFileSync(join(process.cwd(), ".github/workflows/iso.yml"), "utf8");
  assert.match(workflow, /shell: bash\n {8}run: \|\n {10}ISO=/);
});
