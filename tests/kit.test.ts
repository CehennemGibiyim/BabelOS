import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
    "babelos-profile/airootfs/etc/systemd/system/babeld.service",
    "babelos-profile/airootfs/usr/local/bin/babel",
    "babelos-profile/airootfs/usr/local/bin/babel-install",
    "babelos-profile/airootfs/usr/local/bin/babel-wine",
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
  const shells = kit.filter((f) => f.path.endsWith(".sh") || f.path.endsWith("/babel") || f.path.endsWith("/babel-install") || f.path.endsWith("/babel-wine") || f.path.endsWith("/babel-runtime-wine") || f.path.endsWith("/babel-runtime-android") || f.path.endsWith("/babelos-wine-install"));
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
    "systemctl start nftables smbd sshd NetworkManager bluetooth",
    "systemctl is-active -q NetworkManager",
    "systemctl is-active -q bluetooth",
    "nft list chain inet filter input | grep -q 'policy drop'",
    "grep -Fq 'tcp dport { 22, 445 } accept'",
    "pacman -Q pipewire pipewire-alsa pipewire-pulse wireplumber alsa-utils",
    "/usr/lib/systemd/user/pipewire.socket",
    "/usr/lib/systemd/user/pipewire-pulse.socket",
    "/usr/lib/systemd/user/wireplumber.service",
  ]) assert.ok(smoke.includes(expected), `install smoke missing hardware stack assertion: ${expected}`);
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
  assert.match(install, /--noconfirm/, "pacstrap --noconfirm yok (CI interaktif takılır)");
  assert.match(install, /--nvidia/, "babel-install --nvidia (NVIDIA sürücü seçeneği) yok");
  assert.match(install, /babel-hwreport/, "babel-install --help donanım raporunu anmıyor");

  // Donanım envanteri: rapor komutu + araç paketleri + execute izni.
  const hw = kit.find((f) => f.path === "babelos-profile/airootfs/usr/local/bin/babel-hwreport");
  assert.ok(hw, "babel-hwreport airootfs'te yok");
  assert.match(hw!.content, /lspci -k/, "rapor PCI sürücü bilgisi içermiyor");
  assert.match(hw!.content, /libinput list-devices/, "rapor dokunmatik/giriş aygıtlarını içermiyor");
  const packages = kit.find((f) => f.path === "babelos-profile/packages.x86_64")!.content;
  for (const pkg of ["pciutils", "usbutils", "hwinfo", "libinput", "bluez", "sof-firmware", "bubblewrap", "polkit", "polkit-gnome"]) {
    assert.ok(packages.split("\n").includes(pkg), `packages.x86_64 ${pkg} paketi eksik`);
  }


  // Wayland kabuk kiosk yapısı: web kabuğu otomatik tam ekran açılmalı.
  const hypr = kit.find((f) => f.path === "shell/hyprland.conf");
  assert.ok(hypr, "shell/hyprland.conf yok");
  assert.match(
    hypr!.content,
    /exec-once = chromium --app=file:\/\/\/opt\/babel\/web-demo\/index\.html [^\n]*--start-fullscreen/,
    "web kabuğu exec-once satırı tam ekran değil",
  );
  assert.match(hypr!.content, /exec-once = \/usr\/bin\/python3 .*babeld\.py/, "babeld autostart yok");
  assert.match(hypr!.content, /input:touchdevice/, "dokunmatik ekran/tablet girişi (input:touchdevice) yok");
  assert.match(hypr!.content, /XDG_DATA_DIRS.*flatpak\/exports\/share/, "Flatpak desktop entries Wofi arama yoluna eklenmeli");

  const syslinux = kit.find((f) => f.path.endsWith("syslinux/syslinux.cfg"))!.content;
  assert.match(syslinux, /SERIAL 0 115200/, "serial konsol açık olmalı (boot smoke)");
  assert.match(syslinux, /console=ttyS0,115200/, "kernel cmdline serial vermeli");
  assert.match(syslinux, /archisobasedir=%INSTALL_DIR%/);
});
