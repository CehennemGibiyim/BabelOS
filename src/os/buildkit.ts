/* ------------------------------------------------------------------ *
 *  BabelOS · Derleme Kiti
 *  Gerçek Linux tabanlı ISO profili (archiso), babeld daemon, kurulum
 *  betiği, GitHub Actions CI ve GitHub Pages dağıtımı.
 *  "ISO Stüdyosu" uygulaması bu dosyaları ZIP olarak indirir.
 * ------------------------------------------------------------------ */

export interface KitFile {
  path: string;
  content: string;
  lang?: string;
}

const README = `# BabelOS

> Tek dosyalık web demosu ve deneysel, doğrulanmamış Linux derleme kiti.
> Disk kurulumunu gerçek donanımda kullanmayın.

Bu depoda iki ayrı ürün vardır:

1. **Web Kabuğu (\`web/\`)** — tarayıcıda çalışan, pencere yöneticisi, dosya
   sistemi, terminal ve yapay zeka daemon'u içeren BabelOS arayüzü.
   \`npm run build\` çıktısı **tek bir index.html** dosyasıdır; GitHub Pages'e
   olduğu gibi koyulabilir.
2. **Deneysel kit (\`babelos-profile/\`, \`babeld/\`)** — archiso profili ile
   derlenen önyüklenebilir \`.iso\`. İçinde \`babeld\` daemon'u (yerel Ollama +
   Nucleus fallback), Wayland kabuk ve disk kurulum betiği vardır.

## Hızlı başlangıç

\`\`\`bash
# 1) Web kabuğu
npm install && npm run dev        # http://localhost:5173
npm run build                     # dist/index.html → tek dosya

# 2) ISO derle (Arch tabanlı, ~25 dk)
sudo ./build.sh                   # out/babelos-0.12.1-x86_64.iso

# 3) Sanal makinede dene
make qemu

# Kurulum yalnız izole VM'de (bkz. docs/INSTALL.md):
#   sudo BABELOS_ALLOW_INSTALL=1 BABELOS_CONFIRM_DISK=/dev/vda babel-install /dev/vda
# CI install-smoke bu yolu OVMF/EFI sanal makinede sınar; gerçek diskte çalıştırmayın.
\`\`\`

## Ücretsiz zeka katmanı

| Sağlayıcı | Anahtar | Maliyet | Not |
| --- | --- | --- | --- |
| **Ollama** (yerel) | gerekmez | 0 ₺ | \`ollama pull llama3.2\`, çevrimdışı çalışır |
| **Puter.js** (tarayıcı) | gerekmez | değişir | isteğe bağlı; kullanıcı hesabına ücret yansıyabilir |
| **Groq / OpenRouter :free** | ücretsiz anahtar | 0 ₺ | hız sınırlı, tarayıcıdan CORS ile erişilebilir |
| **Nucleus** (gömülü) | gerekmez | 0 ₺ | ağ yoksa devreye giren deterministik motor |

\`babeld\` bu sırayı otomatik dener; hiçbiri yoksa Nucleus ile çalışmaya devam eder.

## Lisans

MIT — kopyala, değiştir, dağıt. Ücretli hiçbir servise bağımlılık yoktur.
`;

const MAKEFILE = `# BabelOS derleme hedefleri
VERSION  ?= 0.12.1
PROFILE  ?= babelos-profile
OUT      ?= out

.PHONY: help web build pages iso qemu clean

help:
	@echo "make web    → geliştirme sunucusu"
	@echo "make build  → tek dosyalık web kabuğu (dist/index.html)"
	@echo "make pages  → GitHub Pages için yayınlama klasörü"
	@echo "make iso    → önyüklenebilir ISO üret"
	@echo "make qemu   → ISO'yu sanal makinede başlat"

web:
	npm install
	npm run dev

build:
	npm install
	npm run build

pages: build
	rm -rf $(OUT)/pages && mkdir -p $(OUT)/pages
	cp dist/index.html $(OUT)/pages/
	cp dist/index.html $(OUT)/pages/404.html
	@echo "→ $(OUT)/pages hazır (gh-pages dalına gönder)"

iso:
	sudo ./build.sh "$(PROFILE)" "$(OUT)"

qemu: iso
	qemu-system-x86_64 -m 4096 -enable-kvm -vga virtio \\
	  -cdrom $(OUT)/babelos-$(VERSION)-x86_64.iso

clean:
	rm -rf $(OUT) work dist
`;

const BUILD_SH = `#!/usr/bin/env bash
# BabelOS ISO derleyici — archiso (releng) tabanlı
set -euo pipefail

PROFILE="\${1:-babelos-profile}"
OUT="\${2:-out}"

# Doğru ad: paket 'mkarchiso' ikiliği sunar; 'archiso' adında komut YOKTUR
# (eski guard yanlış komutu aradığı için her koşulda düşüyordu).
command -v mkarchiso >/dev/null || {
  echo "[!] mkarchiso yok: sudo pacman -S archiso"; exit 1;
}
# Web kabuğu olmadan ISO açılışta boş ekran verir.
[ -f web/index.html ] || {
  echo "[!] web/index.html yok: 'npm run build' çıktısı dist/index.html dosyasını web/ içine koyun."; exit 1;
}

mkdir -p "$OUT"
echo "[*] babeld, web kabuğu ve masaüstü ayarı profile kopyalanıyor..."
AIROOTFS="$PROFILE/airootfs"
mkdir -p "$AIROOTFS/opt/babel/babeld" "$AIROOTFS/opt/babel/web-demo"
cp babeld/babeld.py "$AIROOTFS/opt/babel/babeld/"
cp -r web/. "$AIROOTFS/opt/babel/web-demo/"
install -Dm644 shell/hyprland.lua "$AIROOTFS/etc/xdg/hypr/hyprland.lua"

# Servisleri etkinleştir (systemctl enable'ın oluşturacağı bağlantılar).
link() {
  mkdir -p "$(dirname "$AIROOTFS/etc/systemd/$2")"
  ln -sfn "$1" "$AIROOTFS/etc/systemd/$2"
}
for unit in NetworkManager nftables sshd smb ollama; do
  link "/usr/lib/systemd/system/$unit.service" "system/multi-user.target.wants/$unit.service"
done
link /usr/lib/systemd/system/NetworkManager-dispatcher.service system/dbus-org.freedesktop.nm-dispatcher.service
link /usr/lib/systemd/system/bluetooth.service system/bluetooth.target.wants/bluetooth.service
link /usr/lib/systemd/system/bluetooth.service system/dbus-org.bluez.service
link /usr/lib/systemd/system/systemd-timesyncd.service system/sysinit.target.wants/systemd-timesyncd.service
link /usr/lib/systemd/system/systemd-timesyncd.service system/dbus-org.freedesktop.timesync1.service
link ../pacman-init.service system/multi-user.target.wants/pacman-init.service
link ../babeld.service user/default.target.wants/babeld.service

echo "[*] ISO derleniyor (bu adım 10-30 dk sürer)..."
mkarchiso -v -w work -o "$OUT" "$PROFILE"

# mkarchiso adı profiledef'den üretir (iso_name-iso_version-arch); sabit varsayma yok.
ISO="$(ls -t "$OUT"/*.iso 2>/dev/null | head -n1 || true)"
echo "[✓] hazır: \${ISO:-ISO bulunamadı (out/ boş)}"
echo "    UYARI: ISO doğrulanmadı; gerçek diske yazmayın."
echo "    test:     make qemu"
`;

const PROFILEDEF = `#!/usr/bin/env bash
# archiso profil tanımı
set -e -u

iso_name="babelos"
iso_label="BABEL_OS"
iso_version="0.12.1"
install_dir="babel"
bootmodes=('bios.syslinux' 'uefi.systemd-boot')  # BIOS + UEFI — install-smoke job'u OVMF ile UEFI'yi de doğrular

arch="\${arch:-x86_64}"
work_dir="\${work_dir:-/tmp/babel-build}"
out_dir="\${out_dir:-out}"
data_dir="data"

pacman_conf="pacman.conf"
airootfs_image_type="squashfs"
airootfs_image_tool_options=('-comp' 'xz' '-Xbcj' 'x86' '-b' '1M' '-Xdict-size' '75%')
bootstrap_pkg_list=""

fileformats=('efi' 'img' 'syslinux')

# mkarchiso airootfs dosya modlarını KORUMAZ (cp --no-preserve=ownership,mode):
# çalıştırılacak her komut ve gizli dosya burada tanımlanmalıdır.
# archiso 92+: degerler owner:group:mode (3 alan) — tek alan "755"
# mkarchiso'nun permissions[1] unbound variable hatasiyla ISO derlemesini
# olduruyor (run 49979220045 teşhisi).
file_permissions=(
  ["/etc/shadow"]="0:0:400"
  ["/etc/sudoers.d"]="0:0:750"
  ["/etc/sudoers.d/10-babelos-live"]="0:0:440"
  ["/usr/local/bin/babel"]="root:root:755"
  ["/usr/local/bin/babel-shell"]="root:root:755"
  ["/usr/local/bin/babel-install"]="root:root:755"
  ["/usr/local/bin/babel-hwreport"]="root:root:755"
  ["/usr/local/bin/babel-runtime-wine"]="root:root:755"
  ["/usr/local/bin/babel-runtime-android"]="root:root:755"
  ["/usr/local/bin/babelos-update"]="root:root:755"
  ["/usr/local/bin/babel-wine"]="root:root:755"
  ["/usr/local/bin/babel-flatpak"]="root:root:755"
  ["/usr/local/bin/babel-diagnose"]="root:root:755"
  ["/usr/local/bin/babel-guard"]="root:root:755"
  ["/usr/local/libexec/babelos-wine-install"]="root:root:755"
)
`;

const PACMAN_CONF = `# mkarchiso airootfs kurulumu için pacman yapılandırması
[options]
HoldPkg = pacman glibc
Architecture = auto
Color
CheckSpace
SigLevel = Required DatabaseOptional
LocalFileSigLevel = Optional

[core]
Include = /etc/pacman.d/mirrorlist

[extra]
Include = /etc/pacman.d/mirrorlist
`;

const SYSLINUX_CFG = `# BIOS önyükleme — CI boot smoke için serial konsol açık (ttyS0,115200)
SERIAL 0 115200
DEFAULT arch
PROMPT 0
TIMEOUT 50

LABEL arch
  MENU LABEL BabelOS (x86_64, BIOS - deneysel)
  LINUX /%INSTALL_DIR%/boot/%ARCH%/vmlinuz-linux
  INITRD /%INSTALL_DIR%/boot/%ARCH%/initramfs-linux.img
  APPEND archisobasedir=%INSTALL_DIR% archisolabel=%ARCHISO_LABEL% console=tty0 console=ttyS0,115200
`;

const EFI_LOADER_CONF = `default babelos
timeout 3
editor no
`;

const EFI_ENTRY = `title    BabelOS (x86_64, UEFI - CI install smoke)
sort-key babelos
linux    /babel/boot/x86_64/vmlinuz-linux
initrd   /babel/boot/x86_64/initramfs-linux.img
options  archisobasedir=babel archisolabel=BABEL_OS console=tty0 console=ttyS0,115200
`;

const BABEL_GUARD_UPDATE_SERVICE = `[Unit]
Description=BabelOS malware signature update (ClamAV official database)
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=/usr/bin/freshclam --verbose
Nice=10
IOSchedulingClass=idle
`;

const BABEL_GUARD_UPDATE_TIMER = `[Unit]
Description=Daily BabelOS malware signature update

[Timer]
OnBootSec=10min
OnUnitActiveSec=24h
RandomizedDelaySec=1h
Persistent=true

[Install]
WantedBy=timers.target
`;

const BABELOS_UPDATE_SERVICE = `[Unit]
Description=BabelOS scheduled package update check (babelos-update check)
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=/usr/local/bin/babelos-update check
Nice=10
IOSchedulingClass=idle
`;

const BABELOS_UPDATE_TIMER = `[Unit]
Description=Daily BabelOS package update check

[Timer]
OnBootSec=15min
OnUnitActiveSec=24h
RandomizedDelaySec=2h
Persistent=true

[Install]
WantedBy=timers.target
`;

const BABEL_GUARD = `#!/usr/bin/env bash
# ClamAV wrapper: transparent status, explicit scans, harmless EICAR self-test.
# Never auto-delete, quarantine, fetch arbitrary feeds, or execute samples.
set -euo pipefail
usage() { echo "Usage: babel-guard status | scan <existing-file-or-directory> | self-test"; }
action="\${1:-status}"
case "$action" in
  status)
    /usr/bin/clamscan --version || exit 2
    if compgen -G '/var/lib/clamav/*.cvd' >/dev/null || compgen -G '/var/lib/clamav/*.cld' >/dev/null; then
      echo "Signature database files found."
      find /var/lib/clamav -maxdepth 1 -type f \\( -name '*.cvd' -o -name '*.cld' \\) -printf '%TY-%Tm-%Td %TH:%TM %f\\n' | sort
      newest="$(find /var/lib/clamav -maxdepth 1 -type f \\( -name '*.cvd' -o -name '*.cld' \\) -printf '%T@\\n' | sort -nr | head -n1)"
      age=$(( $(date +%s) - \${newest%.*} ))
      if (( age > 604800 )); then echo "Warning: signatures are older than 7 days." >&2; exit 1; fi
    else
      echo "Signatures not yet installed; connect to the internet and wait for the update timer." >&2
      exit 1
    fi
    if systemctl is-enabled --quiet babel-guard-update.timer; then
      echo "Daily signature update timer: enabled"
    else
      echo "Daily signature update timer: not enabled" >&2
      exit 1
    fi
    ;;
  scan)
    [[ $# -eq 2 && -e "$2" ]] || { usage >&2; exit 2; }
    target="$(realpath -- "$2")"
    [[ "$target" != / ]] || { echo "Refusing a full-root scan; select a directory." >&2; exit 2; }
    exec /usr/bin/clamscan --recursive --infected --no-summary -- "$target"
    ;;
  self-test)
    tmp="$(mktemp -d)"
    trap 'rm -rf -- "$tmp"' EXIT
    chmod 700 "$tmp"
    # EICAR is a harmless industry-standard antivirus test string, not malware.
    printf '%s' 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*' > "$tmp/eicar.com"
    set +e
    /usr/bin/clamscan --infected --no-summary --max-filesize=20M --max-scansize=100M \
      --max-files=5000 --max-recursion=10 --alert-exceeds-max -- "$tmp/eicar.com"
    rc=$?
    set -e
    if [[ "$rc" -eq 1 ]]; then echo "Babel Guard self-test passed (test file detected)."; exit 0; fi
    echo "Self-test failed: clamscan exit=$rc (database may be missing/outdated)." >&2
    exit 2
    ;;
  *) usage >&2; exit 2 ;;
esac
`;

const PACKAGES = `# BabelOS temel paket listesi (x86_64)
base
base-devel
linux
linux-firmware
mkinitcpio
# archiso initramfs hook'ları (resmi releng ile aynı — airootfs.sfs mount)
mkinitcpio-archiso
networkmanager
nftables
openssh
samba
smartmontools
clamav
sudo
polkit
polkit-gnome
bubblewrap
# Disk bağlama/ayırma (babeld + Dosyalar)
udisks2
# Zamanlanmış güncelleme denetimi (checkupdates: sistem DB'sini kirletmeden liste)
pacman-contrib

# Canlı ortamdan kurulum (babel-install)
arch-install-scripts
gptfdisk
dosfstools

# Grafik yığını — Wayland kabuk
hyprland
xdg-desktop-portal-hyprland
wofi
waybar
foot
grim
slurp
mako
noto-fonts
noto-fonts-cjk
noto-fonts-emoji
ttf-jetbrains-mono-nerd

# Yapay zeka yığını
python
python-pip
# ollama-cuda BİLEREK YOK: canlı ISO'da NVIDIA sürücüsü kurulu değil,
# CUDA zaten yüklenemez → GB'lerce ölü ağırlık. CPU-only ollama yeterli
# (kurulum betiği de yalnız ollama pacstrap eder). ISO ~5.2GB → ciddi düşüş.
ollama

# Tarayıcı tabanlı arayüz (BabelOS Web Kabuğu)
chromium

# Donanım envanteri + sürücü araçları (babel-hwreport raporu; dokunmatik/tablet
# libinput, bluetooth bluez, ses sof-firmware — donanım otomatik algılanır)
pciutils
usbutils
hwinfo
libinput
bluez
bluez-utils
sof-firmware
pipewire
pipewire-alsa
pipewire-pulse
wireplumber
alsa-utils

# Araçlar
git
curl
wget
jq
htop
# mkarchiso 'bios.syslinux' doğrulaması paket listesinde syslinux'u ZORUNLU tutar
# (ayrıca image içine /usr/lib/syslinux/bios/*.c32 + isolinux.bin sağlar).
syslinux
`;

const FIRSTBOOT_SILENT = `# BabelOS ISO: systemd-firstboot sihirbazını SİSSİZ varyantla değiştir.
# Vendor birim ttyS0 konsolunda interaktif "Initial Setup" açıyordu (timezone
# sorusu login'i blokluyordu — boot-smoke serial logu ile doğrulandı). Ayrıca
# mkarchiso build sonunda /etc/machine-id'yi 'uninitialized' yazdığı için
# ConditionFirstBoot=true kalır; bu birim ilk boot'ta yalnız machine-id'yi
# sessizce üretir, soru sormaz. /etc/Systemd override: vendor birim tamamen
# değiştirilir (symlink gerekmez, düz dosya yeterli).
[Unit]
Description=BabelOS machine-id kurulumu (sessiz ilk boot)
ConditionFirstBoot=yes

[Service]
Type=oneshot
ExecStart=/usr/bin/systemd-machine-id-setup
RemainAfterExit=yes
`;

const HOSTNAME_CONF = `babelos
`;

const LOCALE_CONF = `LANG=C.UTF-8
`;

const MKINITCPIO_ARCHISO_CONF = `# archiso initramfs hook'ları — resmi releng'airootfs/etc/mkinitcpio.conf.d/archiso.conf
# ile aynı amaç: pacstrap mkinitcpio'su bu snippet'i okuyup initramfs'e archiso
# hook'unu katar; kernel archisobasedir/archisolabel ile airootfs.sfs'i CD'den
# bulur ve mount eder. Hook'un kendisi mkinitcpio-archiso paketinden gelir.
# PXE hook'ları bilinçli yok (mkinitcpio-nfs-utils gerekmez).
HOOKS=(base udev modconf memdisk archiso archiso_loop_mnt block filesystems keyboard)
`;

const SMB_CONF = `# BabelOS Samba yapılandırması — ev paylaşımı (smbd)
# Güvenlik: misafir erişimi yok. Paylaşıma girmeden önce kullanıcıya Samba
# parolası verilmelidir: sudo smbpasswd -a babel
[global]
   workgroup = WORKGROUP
   server string = BabelOS
   security = user
   map to guest = never
   bind interfaces only = no
   smb ports = 445

[homes]
   comment = Kullanıcı ev dizinleri
   browseable = no
   writable = yes
   valid users = %S

[public]
   comment = Genel paylaşım
   path = /srv/samba/public
   public = no
   valid users = babel
   writable = yes
`

const BABELD_USER_SERVICE = `# Kullanıcı hizmeti: oturumdaki kullanıcının ev dizini ve kendi oturum
# belirteciyle ($XDG_RUNTIME_DIR/babeld.token) çalışır.
[Unit]
Description=BabelOS yapay zeka daemon'u (babeld)
# root/sistem oturumları 127.0.0.1:1777'yi kapmasın (masaüstü belirteçsiz kalırdı).
ConditionUser=!@system

[Service]
Type=simple
ExecStart=/usr/bin/python3 /opt/babel/babeld/babeld.py --http 127.0.0.1:1777
Restart=on-failure
RestartSec=2
# Port başka bir kullanıcıdaysa günlüğü doldurmadan seyrekleşerek yeniden dene.
RestartSteps=5
RestartMaxDelaySec=60

[Install]
WantedBy=default.target
`;

const NETWORK_PRESET = `# Ağ NetworkManager'dadır. İlk açılış presetleri systemd-networkd'yi yanında açarsa
# hiçbir arayüzü yönetmeyen wait-online zaman aşımına düşer.
disable systemd-networkd*
`;

const BABELOS_UPDATE = `#!/usr/bin/env bash
# Safe, full Arch update wrapper. Does not add third-party repositories.
set -euo pipefail
STATE=/var/lib/babelos/updates
usage() { echo "Usage: babelos-update check | update | history | rollback <snapper-id>"; }
[[ $# -ge 1 ]] || { usage; exit 2; }
case "$1" in
  check)
    command -v pacman >/dev/null || { echo "pacman not found" >&2; exit 1; }
    repos="$(pacman-conf --repo-list 2>/dev/null || true)"
    if grep -Eiq 'kali' <<< "$repos" || grep -Eiq '^\\s*\\[[^]]*kali[^]]*\\]' /etc/pacman.conf; then
      echo "Refusing update: Kali repositories are configured. Remove them; BabelOS is Arch-based." >&2; exit 1
    fi
    siglevel="$(pacman-conf SigLevel 2>/dev/null || true)"
    grep -Eq '(^|[[:space:]])(Required|PackageRequired)([[:space:]]|$)' <<< "$siglevel" || { echo "Refusing update: pacman package signature verification is not required." >&2; exit 1; }
    echo "Signed configured Arch repositories only. A full system upgrade will be used; no partial upgrades."
    echo "Run with sudo: babelos-update update"
    count=""
    if command -v checkupdates >/dev/null 2>&1; then
      count="$(checkupdates 2>/dev/null | grep -c . || true)"
    elif command -v pacman >/dev/null 2>&1; then
      count="$(pacman -Qu 2>/dev/null | grep -c . || true)"
    fi
    if [ -n "$count" ]; then
      echo "Upgradable packages: $count"
      ts="$(date +%s)"
      json="{\"checkedAt\":$ts,\"upgradable\":$count,\"ok\":true}"
      mkdir -p /var/lib/babelos 2>/dev/null || true
      echo "$json" > /var/lib/babelos/update-check.json 2>/dev/null || true
      mkdir -p "$HOME/.local/state/babelos" 2>/dev/null || true
      echo "$json" > "$HOME/.local/state/babelos/update-check.json" 2>/dev/null || true
    fi
    ;;
  history)
    [[ $EUID -eq 0 ]] || { echo "Run with sudo." >&2; exit 1; }
    ls -1 "$STATE" 2>/dev/null || true
    if command -v snapper >/dev/null && snapper list-configs | grep -q '^root '; then
      echo "Root snapshots:"; snapper -c root list
    else
      echo "No configured system snapshot backend. Backups below are inventory only, not rollback points."
    fi
    ;;
  update)
    [[ $EUID -eq 0 ]] || { echo "Run with sudo: babelos-update update" >&2; exit 1; }
    exec 9>/run/lock/babelos-update.lock
    flock -n 9 || { echo "Another BabelOS update is already running; refusing concurrent update." >&2; exit 1; }
    "$0" check
    id="$(date -u +%Y%m%dT%H%M%SZ)"
    dir="$STATE/$id"
    install -d -m 700 "$dir"
    pacman -Qqe > "$dir/packages.explicit.before"
    cp -a /etc/pacman.conf "$dir/pacman.conf.before"
    if command -v snapper >/dev/null && snapper list-configs | grep -q '^root '; then
      snapper -c root create --type pre --print-number --description "BabelOS update $id" > "$dir/snapshot.pre"
    else
      echo "Notice: no Btrfs/Snapper rollback snapshot is configured; package inventory/config backup is not a full system backup."
    fi
    echo "Full upgrade via signed configured Arch repositories (pacman -Syu). Confirm at pacman's prompt."
    if pacman -Syu; then
      pacman -Qqe > "$dir/packages.explicit.after"
      if [[ -s "$dir/snapshot.pre" ]]; then
        if ! snapper -c root create --type post --pre-number "$(cat "$dir/snapshot.pre")" --description "BabelOS update $id"; then
          echo "Warning: packages updated, but post-update snapshot creation failed." >&2
          echo "Pre-update snapshot $(cat "$dir/snapshot.pre") is retained; inspect the system before rebooting. Record: $dir" >&2
          exit 1
        fi
      fi
      echo "Update completed. Record: $dir"
    else
      echo "Update failed/interrupted. Do not reboot until checking pacman state; inspect $dir." >&2
      exit 1
    fi
    ;;
  rollback)
    [[ $EUID -eq 0 ]] || { echo "Run with sudo." >&2; exit 1; }
    [[ $# -eq 2 && "$2" =~ ^[0-9]+$ ]] || { echo "Usage: sudo babelos-update rollback <snapper-id>" >&2; exit 2; }
    command -v snapper >/dev/null && snapper list-configs | grep -q '^root ' || { echo "No configured Snapper root snapshot. This install cannot perform system rollback." >&2; exit 1; }
    snapper -c root list | grep -Eq "^[[:space:]]*$2[[:space:]]" || { echo "Snapshot $2 not found in root config." >&2; exit 1; }
    echo "Rollback to snapshot $2 requires reboot; review snapshot before confirming."
    read -r -p "Create a bootable rollback snapshot now? [y/N] " answer
    [[ "$answer" == y || "$answer" == Y ]] || exit 0
    snapper -c root rollback "$2"
    echo "Rollback snapshot created. Reboot and verify; original snapshot is retained."
    ;;
  *) usage; exit 2 ;;
esac
`;

const WINE_PRIVILEGED_INSTALL = `#!/usr/bin/env bash
# Root-owned, fixed Wine install operation invoked via pkexec. No arguments.
set -euo pipefail
if [[ "$#" -ne 0 ]]; then
  echo "This helper accepts no arguments." >&2
  exit 64
fi
if [[ "$EUID" -ne 0 ]]; then
  echo "Must be started through pkexec." >&2
  exit 77
fi
if [[ "$(uname -m)" != "x86_64" ]]; then
  echo "Wine module currently supports x86_64 only." >&2
  exit 78
fi
exec /usr/bin/pacman -Syu --needed --noconfirm wine wine-mono winetricks
`;

const BABEL_WINE = `#!/usr/bin/env bash
# Per-app Wine prefixes. Windows programs run in a bubblewrap namespace with
# no network, no host home, no D-Bus, and only a private prefix + Wayland socket.
set -euo pipefail

usage() {
  cat <<'USAGE'
babel-wine — isolated, per-app Wine prefixes
  babel-wine list
  babel-wine create <id>
  babel-wine install <id> <setup.exe>  (disabled pending security review)
  babel-wine run <id> <drive_c-relative.exe>  (disabled pending security review)
  babel-wine remove <id>
  babel-wine smoke <id>  (developer-only Wine process smoke test)
  babel-wine verify <id> (developer-only filesystem/network boundary test)
USAGE
}
fail() { echo "babel-wine: $*" >&2; exit 2; }

command_name="\${1:-help}"
[[ "$command_name" == "help" || "$command_name" == "--help" || "$command_name" == "-h" ]] && { usage; exit 0; }
# Keep arbitrary Windows executable execution closed until the sandbox has passed
# a dedicated security review (Wayland attack surface, resource limits, escape tests).
case "$command_name" in
  install|run) fail "EXE execution is disabled pending BabelOS Wine sandbox security review" ;;
esac
command -v bwrap >/dev/null 2>&1 || fail "bubblewrap is missing; reinstall the BabelOS sandbox package"
command -v wine >/dev/null 2>&1 || fail "Wine is not installed; use the Control Panel Wine module"

root="$HOME/.local/share/babelos/wine"
mkdir -p "$root"
chmod 700 "$root"

if [[ "$command_name" == "list" ]]; then
  shopt -s nullglob
  found=0
  for prefix in "$root"/*; do
    [[ -d "$prefix" && ! -L "$prefix" ]] || continue
    printf '%s\\n' "\${prefix##*/}"
    found=1
  done
  (( found )) || echo "(no Wine prefixes)"
  exit 0
fi

[[ $# -ge 2 ]] || { usage; exit 2; }
id="$2"
[[ "$id" =~ ^[a-z0-9][a-z0-9._-]{0,47}$ ]] || fail "invalid app id"
prefix="$root/$id"
[[ ! -L "$prefix" ]] || fail "prefix must not be a symlink"

if [[ "$command_name" == "create" ]]; then
  [[ $# -eq 2 ]] || fail "create takes only an app id"
  mkdir -p "$prefix"
  chmod 700 "$prefix"
  echo "Created private Wine prefix: $id"
  exit 0
fi

if [[ "$command_name" == "remove" ]]; then
  [[ $# -eq 2 ]] || fail "remove takes only an app id"
  [[ -d "$prefix" ]] || fail "prefix does not exist"
  read -r -p "Permanently delete Wine prefix '$id' and its app data? [y/N] " answer
  [[ "$answer" == "y" || "$answer" == "Y" ]] || { echo "Cancelled."; exit 0; }
  rm -rf -- "$prefix"
  echo "Removed Wine prefix: $id"
  exit 0
fi

[[ -d "$prefix" ]] || fail "prefix does not exist; run babel-wine create $id first"
if [[ "$command_name" == "smoke" || "$command_name" == "verify" ]]; then
  [[ $# -eq 2 ]] || fail "$command_name takes only an app id"
else
  [[ $# -eq 3 ]] || fail "$command_name requires exactly one executable path"
fi

install_source=""
case "$command_name" in
  smoke|verify) ;;
  install)
    install_source="$(realpath -e -- "$3")" || fail "installer file not found"
    [[ -f "$install_source" && "$install_source" =~ \\.[Ee][Xx][Ee]$ ]] || fail "only a regular .exe installer is accepted"
    ;;
  run)
    rel="$3"
    [[ "$rel" != /* && ! "$rel" =~ (^|/)\\.\\.(/|$) ]] || fail "run path must stay inside this app's drive_c"
    target="$(realpath -e -- "$prefix/drive_c/$rel")" || fail "executable not found in this prefix"
    [[ -f "$target" && "$target" == "$prefix/drive_c/"* && "$target" =~ \\.[Ee][Xx][Ee]$ ]] || fail "target must be a .exe inside this prefix's drive_c"
    ;;
  *) fail "unknown command: $command_name" ;;
esac

[[ -n "\${WAYLAND_DISPLAY:-}" && -n "\${XDG_RUNTIME_DIR:-}" ]] || fail "a Wayland desktop session is required"
if [[ "$WAYLAND_DISPLAY" == /* ]]; then
  wayland_socket="$(realpath -e -- "$WAYLAND_DISPLAY")" || fail "Wayland socket not found"
  wayland_name="wayland-0"
else
  [[ "$WAYLAND_DISPLAY" != *"/"* && "$WAYLAND_DISPLAY" != *".."* ]] || fail "invalid Wayland socket name"
  wayland_name="$WAYLAND_DISPLAY"
  wayland_socket="$(realpath -e -- "$XDG_RUNTIME_DIR/$wayland_name")" || fail "Wayland socket not found"
fi
[[ -S "$wayland_socket" ]] || fail "Wayland display is not a socket"
if [[ "$command_name" == "verify" ]]; then
  [[ -f "$HOME/.babel-wine-ci-sentinel" ]] || fail "verify requires the CI host-home sentinel"
  [[ "\${BABEL_WINE_VERIFY_PORT:-}" =~ ^[0-9]{1,5}$ ]] || fail "verify requires a local network probe port"
  (( BABEL_WINE_VERIFY_PORT > 0 && BABEL_WINE_VERIFY_PORT <= 65535 )) || fail "invalid verify port"
fi
uid="$(id -u)"
socket_target="/run/user/$uid/$wayland_name"

sandbox=(
  bwrap --die-with-parent --new-session --unshare-all
  --ro-bind /usr /usr --ro-bind /etc /etc
  --symlink usr/bin /bin --symlink usr/lib /lib --symlink usr/lib /lib64
  --proc /proc --dev /dev --tmpfs /tmp --tmpfs /run
  --dir /run/user --dir "/run/user/$uid"
  --bind "$prefix" /prefix
  --dir /dev/dri
  --ro-bind "$wayland_socket" "$socket_target"
)
for render_node in /dev/dri/renderD*; do
  [[ -e "$render_node" ]] && sandbox+=(--dev-bind "$render_node" "$render_node")
done
if [[ "$command_name" == "install" ]]; then
  # Bind only the chosen file, never its parent (could be / or the whole home).
  sandbox+=(--dir /input --ro-bind "$install_source" /input/setup.exe)
fi
sandbox+=(
  --clearenv
  --setenv HOME /prefix
  --setenv XDG_CONFIG_HOME /prefix/.config
  --setenv XDG_CACHE_HOME /prefix/.cache
  --setenv PATH /usr/bin:/bin
  --setenv LANG "\${LANG:-C.UTF-8}"
  --setenv WINEPREFIX /prefix
  --setenv WINEARCH win64
  --setenv XDG_RUNTIME_DIR "/run/user/$uid"
  --setenv WAYLAND_DISPLAY "$wayland_name"
  --setenv QT_QPA_PLATFORM wayland
  --chdir /prefix
)
if [[ "$command_name" == "verify" ]]; then
  sandbox+=(--setenv BABEL_WINE_VERIFY_HOME "$HOME" --setenv BABEL_WINE_VERIFY_PORT "$BABEL_WINE_VERIFY_PORT")
fi

if [[ "$command_name" == "install" ]]; then
  echo "Installing into isolated prefix '$id' (network disabled; installer directory read-only)."
  exec "\${sandbox[@]}" wine /input/setup.exe
elif [[ "$command_name" == "smoke" ]]; then
  echo "Starting Wine built-in Notepad inside the isolated prefix (developer smoke test)."
  exec "\${sandbox[@]}" wine notepad
elif [[ "$command_name" == "verify" ]]; then
  echo "Checking home-directory and loopback-network isolation inside Bubblewrap."
  exec "\${sandbox[@]}" /usr/bin/python -c 'import os,socket,sys; assert os.path.isdir("/prefix"); assert not os.path.exists(os.environ["BABEL_WINE_VERIFY_HOME"]+"/.babel-wine-ci-sentinel"); s=socket.socket(); s.settimeout(1); sys.exit(1 if s.connect_ex(("127.0.0.1", int(sys.argv[1]))) == 0 else 0)' "$BABEL_WINE_VERIFY_PORT"
else
  exec "\${sandbox[@]}" wine "/prefix/drive_c/$rel"
fi
`;

const WINE_RUNTIME = `#!/usr/bin/env bash
# BabelOS isteğe bağlı Wine çalışma zamanı — ISO'ya gömülmez.
# Kullanım: sudo babel-runtime-wine install | status
set -euo pipefail

command_name="\${1:-help}"
case "$command_name" in
  status)
    if pacman -Q wine wine-mono winetricks >/dev/null 2>&1; then
      echo "Wine çalışma zamanı kurulu."
      pacman -Q wine wine-mono winetricks
    else
      echo "Wine çalışma zamanı kurulu değil (isteğe bağlı modül)."
      exit 1
    fi
    ;;
  install)
    if [[ "$(uname -m)" != "x86_64" ]]; then
      echo "Hata: ilk Wine modülü yalnız x86_64 ISO içindir." >&2; exit 2
    fi
    if [[ "$EUID" -ne 0 ]]; then
      echo "Kullanım: sudo babel-runtime-wine install" >&2; exit 2
    fi
    if ! command -v pacman >/dev/null 2>&1; then
      echo "Hata: bu sistemde pacman yok; kurulum desteklenmiyor." >&2; exit 2
    fi
    echo "Bu işlem ağdan Wine, Wine Mono ve Winetricks paketlerini indirecek."
    echo "Paket boyutu ve pacman onayı sonraki adımda gösterilir."
    read -r -p "İsteğe bağlı Wine modülünü kur? [y/N] " answer
    [[ "$answer" == "y" || "$answer" == "Y" ]] || { echo "İptal edildi."; exit 0; }
    pacman -Syu --needed wine wine-mono winetricks
    echo "Wine araçları kuruldu. Güvenlik notu: henüz BabelOS sandbox/uygulama başlatıcısı yok."
    echo "Güvenilmeyen EXE dosyalarını çalıştırmayın; bu komut hiçbir uygulamayı çalıştırmaz."
    ;;
  *)
    echo "Kullanım: sudo babel-runtime-wine install | babel-runtime-wine status"
    exit 2
    ;;
esac
`;

const ANDROID_RUNTIME_STATUS = `#!/usr/bin/env bash
# Read-only Waydroid prerequisite report. No package/module changes are made.
set -euo pipefail

usage() {
  echo "Usage: babel-runtime-android status | install"
}
action="\${1:-help}"
[[ $# -eq 1 ]] || { usage >&2; exit 2; }
case "$action" in status|install) ;; *) usage >&2; exit 2 ;; esac

if [[ "$action" == "install" ]]; then
  [[ "$EUID" -eq 0 ]] || { echo "Run with sudo: babel-runtime-android install" >&2; exit 2; }
  [[ "$(uname -m)" == "x86_64" ]] || { echo "Waydroid runtime package flow currently targets x86_64 only." >&2; exit 2; }
  command -v pacman >/dev/null 2>&1 || { echo "pacman not found; install is supported only on Arch-based BabelOS." >&2; exit 2; }
  repos="$(pacman-conf --repo-list 2>/dev/null || true)"
  if grep -Eiq 'kali' <<< "$repos" || grep -Eiq '^\\s*\\[[^]]*kali[^]]*\\]' /etc/pacman.conf; then
    echo "Refusing install: Kali repositories are configured. BabelOS uses Arch repositories only." >&2; exit 1
  fi
  siglevel="$(pacman-conf SigLevel 2>/dev/null || true)"
  grep -Eq '(^|[[:space:]])(Required|PackageRequired)([[:space:]]|$)' <<< "$siglevel" || {
    echo "Refusing install: pacman package signature verification is not required." >&2; exit 1;
  }
  echo "This installs Waydroid and LXC from configured signed Arch repositories using a full system upgrade."
  echo "It does not initialize/download Android images, start a container, or install Google Play."
  read -r -p "Continue? [y/N] " answer
  [[ "$answer" == "y" || "$answer" == "Y" ]] || { echo "Cancelled."; exit 0; }
  state=/var/lib/babelos/android-runtime
  install -d -m 700 "$state"
  stamp="$(date -u +%Y%m%dT%H%M%SZ)"
  pacman -Qqe > "$state/packages.$stamp.before"
  snapshot_pre=""
  if command -v snapper >/dev/null 2>&1 && snapper list-configs | grep -q '^root '; then
    snapshot_pre="$(snapper -c root create --type pre --print-number --description "BabelOS Android runtime $stamp")"
    echo "Pre-update Snapper snapshot: $snapshot_pre"
  else
    echo "Notice: no configured root Snapper snapshot; package inventory is not a rollback backup." >&2
  fi
  if pacman -Syu --needed waydroid lxc; then
    pacman -Qqe > "$state/packages.$stamp.after"
    if [[ -n "$snapshot_pre" ]]; then
      if snapper -c root create --type post --pre-number "$snapshot_pre" --description "BabelOS Android runtime $stamp"; then
        echo "Rollback snapshot: sudo babelos-update rollback $snapshot_pre"
      else
        echo "Warning: post snapshot creation failed; pre snapshot $snapshot_pre is retained." >&2
      fi
    fi
    echo "Waydroid and LXC packages installed; Android images were not initialized or downloaded."
  else
    echo "Package operation failed/interrupted. Inspect pacman state before rebooting." >&2
    if [[ -n "$snapshot_pre" ]]; then echo "Pre-update rollback snapshot: sudo babelos-update rollback $snapshot_pre" >&2; fi
    exit 1
  fi
  exit 0
fi

failed=0
report() {
  local label="$1" ok="$2" detail="$3"
  if [[ "$ok" == "yes" ]]; then
    printf '[OK]   %s: %s\\n' "$label" "$detail"
  else
    printf '[MISS] %s: %s\\n' "$label" "$detail"
    failed=1
  fi
}

[[ "$(uname -m)" == "x86_64" ]] && report architecture yes "$(uname -m)" || report architecture no "Waydroid module target is x86_64 only"
wayland_socket=""
if [[ -n "\${WAYLAND_DISPLAY:-}" ]]; then
  if [[ "$WAYLAND_DISPLAY" == /* ]]; then
    wayland_socket="$WAYLAND_DISPLAY"
  elif [[ -n "\${XDG_RUNTIME_DIR:-}" && "$WAYLAND_DISPLAY" != *".."* && "$WAYLAND_DISPLAY" != *"/"* ]]; then
    wayland_socket="$XDG_RUNTIME_DIR/$WAYLAND_DISPLAY"
  fi
fi
[[ -n "$wayland_socket" && -S "$wayland_socket" ]] \\
  && report wayland yes "session socket detected" || report wayland no "an active Wayland session and socket are required"

kernel_config="/boot/config-$(uname -r)"
if [[ -r /proc/config.gz ]] && command -v zgrep >/dev/null 2>&1; then
  kernel_config="/proc/config.gz"
  config_grep=(zgrep -E)
elif [[ -r "$kernel_config" ]]; then
  config_grep=(grep -E)
else
  kernel_config=""
fi
if [[ -n "$kernel_config" ]]; then
  if "\${config_grep[@]}" '^(CONFIG_ANDROID_BINDER_IPC|CONFIG_ANDROID_BINDERFS)=y$' "$kernel_config" | grep -q '^CONFIG_ANDROID_BINDER_IPC=y$'; then
    report binder-ipc yes "kernel config enables CONFIG_ANDROID_BINDER_IPC"
  else
    report binder-ipc no "kernel config does not confirm CONFIG_ANDROID_BINDER_IPC=y"
  fi
  if "\${config_grep[@]}" '^(CONFIG_ANDROID_BINDER_IPC|CONFIG_ANDROID_BINDERFS)=y$' "$kernel_config" | grep -q '^CONFIG_ANDROID_BINDERFS=y$'; then
    report binderfs yes "kernel config enables CONFIG_ANDROID_BINDERFS"
  else
    report binderfs no "kernel config does not confirm CONFIG_ANDROID_BINDERFS=y"
  fi
else
  report kernel-config no "kernel configuration is not readable"
fi
if [[ -e /dev/binder || -e /dev/binderfs/binder || -e /dev/binderfs ]]; then
  report binder-device yes "binder device or binderfs detected"
else
  report binder-device no "no /dev/binder or /dev/binderfs; kernel binder support is not confirmed"
fi
if [[ -d /sys/module/binder_linux || -d /sys/module/binder ]]; then
  report binder-module yes "binder kernel module is loaded"
else
  report binder-module no "binder kernel module is not loaded"
fi
if command -v waydroid >/dev/null 2>&1; then
  report waydroid yes "$(command -v waydroid)"
else
  report waydroid no "Waydroid runtime is not installed"
fi
if [[ "$failed" -eq 0 ]]; then
  echo "Prerequisite probe passed; this does not certify container security or provide an APK install/launch bridge."
else
  echo "Not ready: this command is read-only and does not install packages, load modules, or initialize Android images."
fi
exit "$failed"
`;

const BABEL_FLATPAK = `#!/usr/bin/env bash
# Curated Flathub app manager. User-scoped installs only; no arbitrary IDs/URLs.
set -euo pipefail
readonly FLATHUB_REPO="https://dl.flathub.org/repo/flathub.flatpakrepo"
APP_ALIASES=(firefox vlc gimp libreoffice)
resolve_app() {
  case "$1" in
    firefox) printf '%s' 'org.mozilla.firefox' ;;
    vlc) printf '%s' 'org.videolan.VLC' ;;
    gimp) printf '%s' 'org.gimp.GIMP' ;;
    libreoffice) printf '%s' 'org.libreoffice.LibreOffice' ;;
    *) return 1 ;;
  esac
}
usage() {
  cat <<'USAGE'
babel-flatpak — curated user-level Flathub apps
  babel-flatpak list
  babel-flatpak install <firefox|vlc|gimp|libreoffice>
  babel-flatpak run <alias>
  babel-flatpak remove <alias>
  babel-flatpak update

Flatpak itself is optional. Install it on BabelOS with: sudo pacman -Syu --needed flatpak
USAGE
}
[[ $# -ge 1 ]] || { usage; exit 2; }
command -v flatpak >/dev/null 2>&1 || { echo "Flatpak is not installed; it is an optional runtime." >&2; exit 1; }
action="$1"
if [[ "$action" == "update" ]]; then
  [[ $# -eq 1 ]] || { usage; exit 2; }
  exec flatpak update --user
fi
if [[ "$action" == "list" ]]; then
  [[ $# -eq 1 ]] || { usage; exit 2; }
  for alias in "\${APP_ALIASES[@]}"; do
    app_id="$(resolve_app "$alias")"
    if flatpak info --user "$app_id" >/dev/null 2>&1; then state=installed; else state=available; fi
    printf '%-14s %-32s %s\\n' "$alias" "$app_id" "$state"
  done
  exit 0
fi
[[ $# -eq 2 ]] || { usage; exit 2; }
case "$action" in install|run|remove) ;; *) usage; exit 2 ;; esac
alias="$2"
app_id="$(resolve_app "$alias")" || { echo "Unknown app alias: $alias" >&2; exit 2; }
case "$action" in
  install)
    # Flatpak repository configuration carries Flathub's signing key; the
    # interactive install displays permissions and asks for confirmation.
    flatpak remote-add --user --if-not-exists flathub "$FLATHUB_REPO"
    flatpak install --user flathub "$app_id"
    echo "Installed $alias. Review declared permissions with: flatpak info --show-permissions $app_id"
    ;;
  run)
    flatpak info --user "$app_id" >/dev/null 2>&1 || { echo "$alias is not installed for this user; run: babel-flatpak install $alias" >&2; exit 1; }
    exec flatpak run "$app_id"
    ;;
  remove)
    flatpak info --user "$app_id" >/dev/null 2>&1 || { echo "$alias is not installed for this user." >&2; exit 1; }
    flatpak uninstall --user "$app_id"
    ;;
esac
`;

const BABEL_CLI = `#!/usr/bin/env bash
# babel — BabelOS komut satırı zeka arayüzü (babeld v1)
# Kullanım: babel "istek"
#          babel @notlar.md "bu dosyayı özetle"   → @ ile dosya bağlamı
set -euo pipefail

URL="\${BABEL_URL:-http://127.0.0.1:1777}"
TOKEN_FILE="\${BABELD_TOKEN_FILE:-\${XDG_RUNTIME_DIR:-$HOME/.cache/babelos}/babeld.token}"

FILES=()
ARGS=()
DIAGNOSE=0
for a in "$@"; do
  case "$a" in
    --diagnose) DIAGNOSE=1 ;;
    @*) FILES+=("\${a#@}") ;;
    *)   ARGS+=("$a") ;;
  esac
done
PROMPT="\${ARGS[*]:-}"

if [ -z "$PROMPT" ] && [ "$DIAGNOSE" = "0" ]; then
  echo 'babel — kullanım: babel [@dosya ...] istek | babel --diagnose [istek]'
  exit 0
fi

TOKEN=""
if [ -r "$TOKEN_FILE" ]; then TOKEN="$(<"$TOKEN_FILE")"; fi
if [[ ! "$TOKEN" =~ ^[0-9a-f]{64}$ ]]; then
  echo "babel: babeld oturum belirteci yok ($TOKEN_FILE). babeld çalışıyor mu? systemctl --user status babeld" >&2
  exit 1
fi

if [ "$DIAGNOSE" = "1" ]; then
  DIAG="$(curl -sS --max-time 15 "$URL/v1/diagnostics" --config <(printf 'header = "X-Babel-Token: %s"\\n' "$TOKEN"))" || {
    echo "babel: babeld tanılama verisi alınamadı ($URL)" >&2; exit 1; }
  if [ -z "$PROMPT" ]; then
    printf '%s' "$DIAG" | python3 -c 'import json, sys; d = json.load(sys.stdin); [print(x) for x in d.get("summary", [])]'
    exit 0
  fi
  PROMPT="$(printf 'Sistem tanılaması (salt-okunur ölçüm JSON):
%s

Kullanıcının sorunu: %s

Önce sorunu açıkla, sonra adım adım çözüm komutlarını ayrı kod bloklarında ver. Komutları kendin çalıştırma; yıkıcı olabilecek her adımda uyar.' "$DIAG" "$PROMPT")"
fi

PAYLOAD="$(python3 - "$PROMPT" \${FILES[@]+"\${FILES[@]}"} <<'PY'
import json, sys
print(json.dumps({"messages": [{"role": "user", "content": sys.argv[1]}],
                  "files": sys.argv[2:], "stream": False, "tools": True}, ensure_ascii=False))
PY
)"

# Belirteç komut satırında (ps çıktısında) görünmesin: curl'e --config ile verilir.
RESP="$(printf '%s' "$PAYLOAD" | curl -sS "$URL/v1/chat" -H 'Content-Type: application/json' \\
  --config <(printf 'header = "X-Babel-Token: %s"\\n' "$TOKEN") --data-binary @-)" || {
  echo "babel: babeld'e ulaşılamıyor: $URL" >&2
  exit 1
}
printf '%s' "$RESP" | python3 -c '
import json, sys
try:
    data = json.load(sys.stdin)
except ValueError:
    sys.exit("babel: babeld geçersiz yanıt verdi")
if "error" in data:
    sys.exit("babel: " + str(data["error"]))
print(data.get("text", ""))
'
`;

const BABEL_DIAGNOSE = `#!/usr/bin/env bash
# babel-diagnose — salt-okunur sistem tanılama raporu (AI sorun giderme bağlamı)
# Kullanım: babel-diagnose [--json]
# Önce çalışan babeld üzerinden dener; yanıt yoksa doğrudan ölçüm yapar.
set -euo pipefail

URL="\${BABEL_URL:-http://127.0.0.1:1777}"
TOKEN_FILE="\${BABELD_TOKEN_FILE:-\${XDG_RUNTIME_DIR:-$HOME/.cache/babelos}/babeld.token}"
JSON=0
if [ "\${1:-}" = "--json" ]; then JSON=1; fi

print_summary() {
  python3 -c 'import json, sys; d = json.load(sys.stdin); [print(x) for x in d.get("summary", [])]'
}

TOKEN=""
if [ -r "$TOKEN_FILE" ]; then TOKEN="$(<"$TOKEN_FILE")"; fi
if [[ "$TOKEN" =~ ^[0-9a-f]{64}$ ]]; then
  if RESP="$(curl -sS --max-time 15 "$URL/v1/diagnostics" --config <(printf 'header = "X-Babel-Token: %s"\\n' "$TOKEN"))"; then
    if [ "$JSON" = "1" ]; then
      printf '%s\\n' "$RESP"
    else
      printf '%s' "$RESP" | print_summary
    fi
    exit 0
  fi
fi

echo "babel-diagnose: babeld yanıt vermiyor, doğrudan ölçüm yapılıyor..." >&2
if [ "$JSON" = "1" ]; then
  exec python3 /opt/babel/babeld/babeld.py --diagnose
fi
python3 /opt/babel/babeld/babeld.py --diagnose | print_summary
`;

const HWREPORT = `#!/usr/bin/env bash
# babel-hwreport — BabelOS canlı ortam donanım/sürücü raporu
# Kullanım: babel-hwreport [çıktı-dosyası]   (varsayılan: ~/donanim-raporu.txt)
set -uo pipefail
umask 077
OUT="\${1:-$HOME/donanim-raporu.txt}"
{
  echo "=== BabelOS Donanım Raporu ==="
  echo "tarih: $(date -Is)  çekirdek: $(uname -r)  mimari: $(uname -m)"
  echo "komut satırı: $(cat /proc/cmdline 2>/dev/null || echo unavailable)"
  echo
  echo "--- Firmware ve güvenli önyükleme ---"
  if [[ -d /sys/firmware/efi ]]; then
    echo "firmware: UEFI"
    if command -v bootctl >/dev/null 2>&1; then bootctl status 2>&1 | grep -Ei 'secure boot|firmware|boot loader' || true; fi
  else
    echo "firmware: BIOS/Legacy veya EFI değişkenleri görünmüyor"
  fi
  echo
  echo "--- CPU ---"
  grep -m1 "model name" /proc/cpuinfo || grep -m1 "Model" /proc/cpuinfo || true
  echo "çekirdek: $(nproc)"
  echo
  echo "--- Bellek ---"
  free -h
  echo
  echo "--- Depolama ---"
  lsblk -o NAME,SIZE,TYPE,MODEL 2>/dev/null || true
  echo
  echo "--- Disk sağlığı (S.M.A.R.T.) ---"
  if command -v smartctl >/dev/null 2>&1; then
    smartctl --scan 2>/dev/null | awk '{print $1}' | while read -r d; do
      echo "[$d]"
      smartctl -H -A "$d" 2>/dev/null | grep -E "Model Family|Device Model|SMART overall|Power_On_Hours|Reallocated_Sector|Pending" || true
    done
  else
    echo "smartmontools yok"
  fi
  echo
  echo "--- PCI (sürücüler dahil) ---"
  lspci -k 2>/dev/null || echo "pciutils yok"
  echo
  echo "--- USB ---"
  lsusb 2>/dev/null || echo "usbutils yok"
  echo
  echo "--- Giriş aygıtları (dokunmatik dahil) ---"
  libinput list-devices 2>/dev/null | grep -E "^(Device|Capabilities|Kernel)" || echo "libinput yok"
  echo
  echo "--- Ağ ve Wi-Fi ---"
  ip -br link 2>/dev/null || echo "ip aracı yok"
  ip -br addr 2>/dev/null || true
  if command -v nmcli >/dev/null 2>&1; then
    nmcli -t -f DEVICE,TYPE,STATE,CONNECTION device status 2>&1 || true
    nmcli radio wifi 2>&1 || true
  else
    echo "NetworkManager CLI yok; bağlantı durumu doğrulanamadı"
  fi
  echo
  echo "--- Bluetooth ---"
  if command -v bluetoothctl >/dev/null 2>&1; then
    bluetoothctl show 2>&1 || echo "Bluetooth denetleyicisi yok veya servis çalışmıyor"
  else
    echo "bluetoothctl yok"
  fi
  echo
  echo "--- Ses aygıtları ---"
  if command -v wpctl >/dev/null 2>&1; then
    wpctl status 2>&1 || echo "PipeWire durumu alınamadı"
  elif command -v pactl >/dev/null 2>&1; then
    pactl info 2>&1 || echo "PulseAudio uyumluluk durumu alınamadı"
  else
    echo "Ses denetim aracı yok; donanım/ses yolu doğrulanamadı"
  fi
  echo
  echo "--- Güç ve pil ---"
  if compgen -G "/sys/class/power_supply/*" >/dev/null; then
    for f in /sys/class/power_supply/*/type /sys/class/power_supply/*/status /sys/class/power_supply/*/capacity; do
      [[ -r "$f" ]] && printf '%s: %s\\n' "$f" "$(cat "$f")"
    done
  else
    echo "Pil/ACPI güç aygıtı raporlanmadı"
  fi
  if [[ -r /sys/power/mem_sleep ]]; then echo "uyku modları: $(cat /sys/power/mem_sleep)"; fi
  echo
  echo "--- Ekranlar ---"
  (hyprctl monitors 2>/dev/null || wlr-randr 2>/dev/null || echo "ekran bilgisi yok")
  echo
  echo "--- Sürücü özeti ---"
  hwinfo --short 2>/dev/null || echo "hwinfo yok"
} | tee "$OUT" || { echo "HATA: Donanım raporu dosyaya yazılamadı: $OUT" >&2; exit 1; }
echo
echo "Rapor kaydedildi (yalnız kullanıcı okuyabilir): $OUT"
`;

const INSTALL_SH = `#!/usr/bin/env bash
# BabelOS disk kurulumu — güvenlik kapağı: yalnız izole VM smoke (CI) için
# BABELOS_ALLOW_INSTALL=1 ile açılır. Gerçek disklerde çalıştırmayın.
set -euo pipefail
# Kurulan dosya ve dizinler, çağıranın umask'ından bağımsız herkesçe okunabilir olsun.
umask 022
if [ "\${BABELOS_ALLOW_INSTALL:-}" != "1" ]; then
  echo "HATA: Deneysel kurulum devre dışı. Gerçek disklerde kullanmayın." >&2
  echo "      İzole VM smoke: BABELOS_ALLOW_INSTALL=1 BABELOS_CONFIRM_DISK=/dev/vda babel-install /dev/vda" >&2
  exit 1
fi

NVIDIA=0
DISK=""
for arg in "$@"; do
  case "$arg" in
    --nvidia) NVIDIA=1 ;;
    -h|--help)
      echo "kullanım: babel-install /dev/sdX [--nvidia]"
      echo "  --nvidia  NVIDIA GPU için açık çekirdek modülü (nvidia-open + nvidia-utils) kur"
      echo "  'babel' kullanıcısının parolası sorulur (etkileşimsiz: BABELOS_PASSWORD)."
      echo "  Canlı ortamda donanım raporu: babel-hwreport"
      exit 0 ;;
    -*) echo "HATA: bilinmeyen seçenek: $arg" >&2; exit 1 ;;
    *)
      [ -z "$DISK" ] || { echo "HATA: yalnız bir hedef disk belirtin." >&2; exit 1; }
      DISK="$arg" ;;
  esac
done
[ -z "$DISK" ] && { echo "kullanım: babel-install /dev/sdX [--nvidia]"; exit 1; }
[[ "$EUID" -eq 0 ]] || { echo "HATA: Kurulum root olarak çalıştırılmalı." >&2; exit 1; }
[[ "$DISK" == /dev/* && -b "$DISK" ]] || { echo "HATA: Hedef, /dev altında mevcut bir blok aygıtı olmalı: $DISK" >&2; exit 1; }
command -v lsblk >/dev/null || { echo "HATA: lsblk bulunamadı; hedef güvenle doğrulanamıyor." >&2; exit 1; }
DEVICE_TYPE="$(lsblk --noheadings --nodeps --output TYPE -- "$DISK" | tr -d '[:space:]')"
[[ "$DEVICE_TYPE" == "disk" ]] || { echo "HATA: Bölüm değil, tam disk aygıtı belirtin: $DISK" >&2; exit 1; }
MOUNTPOINTS="$(lsblk --noheadings --raw --output MOUNTPOINT -- "$DISK")"
if grep -q '[^[:space:]]' <<< "$MOUNTPOINTS"; then
  echo "HATA: Hedef diskin bağlı (mount edilmiş) bölümü var; önce ayırın: $DISK" >&2
  exit 1
fi
[[ "\${BABELOS_CONFIRM_DISK:-}" == "$DISK" ]] || {
  echo "HATA: Silme işlemini onaylamak için hedefi aynen yazın: BABELOS_CONFIRM_DISK=$DISK" >&2
  exit 1
}

# Diske dokunmadan önce: araçlar, parola girişi ve paket depoları hazır olmalı.
for tool in sgdisk mkfs.fat mkfs.ext4 pacstrap genfstab arch-chroot blkid udevadm; do
  command -v "$tool" >/dev/null || { echo "HATA: $tool bulunamadı (BabelOS canlı ISO'sunda çalıştırın)." >&2; exit 1; }
done
if [ -z "\${BABELOS_PASSWORD:-}" ] && [ ! -t 0 ]; then
  echo "HATA: Etkileşimli terminal yok; parolayı BABELOS_PASSWORD ile verin." >&2
  exit 1
fi
systemctl start pacman-init.service
if command -v nm-online >/dev/null; then nm-online -q -t 60 || echo "Uyarı: ağ henüz hazır görünmüyor." >&2; fi
PROBE="$(mktemp -d)"
mkdir -p "$PROBE/local"
# pacman indirmeyi 'alpm' kullanıcısıyla yapar (DownloadUser): mktemp'in 0700 dizinine giremez.
chmod 755 "$PROBE"
pacman -Sy --dbpath "$PROBE" --logfile /dev/null || {
  rm -rf "$PROBE"
  echo "HATA: Paket depolarına erişilemiyor; disk değiştirilmedi." >&2
  exit 1
}
rm -rf "$PROBE"

echo "⚠  $DISK üzerindeki tüm veriler silinecek. \${BABELOS_INSTALL_DELAY:-10} sn içinde Ctrl+C ile vazgeç."
sleep "\${BABELOS_INSTALL_DELAY:-10}"

echo "[1/8] disk bölümleniyor..."
sgdisk --zap-all "$DISK"
sgdisk -n 1:0:+1G -t 1:ef00 -c 1:"EFI" "$DISK"
sgdisk -n 2:0:0    -t 2:8300 -c 2:"root" "$DISK"
udevadm settle

# Adı rakamla biten aygıtlarda (nvme0n1, mmcblk0) bölüm adı "p" alır.
SEP=""
if [[ "$DISK" =~ [0-9]$ ]]; then SEP="p"; fi
ESP="\${DISK}\${SEP}1"
ROOT="\${DISK}\${SEP}2"

echo "[2/8] biçimlendiriliyor..."
mkfs.fat -F32 "$ESP"
mkfs.ext4 -F "$ROOT"
mount "$ROOT" /mnt
# ESP doğrudan /boot'a bağlanır: çekirdek güncellemeleri systemd-boot'un okuduğu yere yazılır.
mount --mkdir -o fmask=0077,dmask=0077 "$ESP" /mnt/boot

echo "[3/8] temel sistem kuruluyor..."
if [ "\${BABELOS_MINIMAL:-}" = "1" ]; then
  # CI smoke: boot + login için gereken asgari küme (~200 MB; TCG'de hızlı).
  PKGS="base linux"
  # Guard install smoke uses the production ClamAV/network packages and setup
  # path while keeping unrelated desktop packages out of the disposable VM.
  if [ "\${BABELOS_GUARD_SMOKE:-}" = "1" ]; then PKGS="$PKGS clamav networkmanager"; fi
else
  PKGS="base base-devel linux linux-firmware mkinitcpio dosfstools networkmanager nftables openssh samba smartmontools clamav sudo polkit polkit-gnome bubblewrap udisks2 hyprland xdg-desktop-portal-hyprland wofi waybar foot grim slurp mako noto-fonts noto-fonts-cjk noto-fonts-emoji ttf-jetbrains-mono-nerd python python-pip ollama chromium pciutils usbutils hwinfo libinput bluez bluez-utils sof-firmware pipewire pipewire-alsa pipewire-pulse wireplumber alsa-utils git curl wget jq htop"
  if [ "$NVIDIA" = "1" ]; then PKGS="$PKGS nvidia-open nvidia-utils"; fi
fi
pacstrap -K /mnt $PKGS

genfstab -U /mnt >> /mnt/etc/fstab

echo "[4/8] BabelOS dosyaları kopyalanıyor..."
mkdir -p /mnt/opt/babel
cp -r /opt/babel/. /mnt/opt/babel/
for tool in babel babel-shell babel-guard babel-hwreport babel-runtime-wine babel-runtime-android babelos-update babel-wine babel-flatpak babel-diagnose; do
  install -Dm755 "/usr/local/bin/$tool" "/mnt/usr/local/bin/$tool"
done
install -Dm755 /usr/local/libexec/babelos-wine-install /mnt/usr/local/libexec/babelos-wine-install
for config in etc/nftables.conf etc/samba/smb.conf etc/hostname etc/locale.conf \\
  etc/xdg/hypr/hyprland.lua etc/profile.d/babel-session.sh \\
  etc/systemd/user/babeld.service etc/tmpfiles.d/babelos.conf \\
  etc/systemd/system-preset/00-babelos.preset \\
  etc/systemd/system/babel-guard-update.service etc/systemd/system/babel-guard-update.timer \
  etc/systemd/system/babelos-update.service etc/systemd/system/babelos-update.timer; do
  install -Dm644 "/$config" "/mnt/$config"
done

echo "[5/8] servisler etkinleştiriliyor..."
if [ "\${BABELOS_MINIMAL:-}" != "1" ]; then
  systemctl --root=/mnt enable NetworkManager bluetooth nftables sshd smb ollama systemd-timesyncd
  systemctl --root=/mnt --global enable babeld.service
fi
# Babel Guard ships in the full profile; the dedicated CI flag mirrors its setup path.
if [ "\${BABELOS_MINIMAL:-}" != "1" ] || [ "\${BABELOS_GUARD_SMOKE:-}" = "1" ]; then
  systemctl --root=/mnt enable babel-guard-update.timer
fi
systemctl --root=/mnt enable babelos-update.timer

echo "[6/8] kullanıcı oluşturuluyor..."
arch-chroot /mnt useradd --create-home --groups wheel --shell /bin/bash babel
if [ -n "\${BABELOS_PASSWORD:-}" ]; then
  printf 'babel:%s\\n' "$BABELOS_PASSWORD" | arch-chroot /mnt chpasswd
else
  until arch-chroot /mnt passwd babel; do echo "Parola belirlenemedi; tekrar deneyin." >&2; done
fi
# Yönetici işlemleri parola ister (parolasız sudo yok).
install -Dm440 /dev/stdin /mnt/etc/sudoers.d/10-wheel <<<'%wheel ALL=(ALL:ALL) ALL'

echo "[7/8] önyükleyici..."
ROOT_UUID="$(blkid -s UUID -o value "$ROOT")"
arch-chroot /mnt bootctl install
mkdir -p /mnt/boot/loader/entries
cat > /mnt/boot/loader/loader.conf <<'LOADER'
default babel
timeout 3
LOADER
cat > /mnt/boot/loader/entries/babel.conf <<ENTRY
title   BabelOS
linux   /vmlinuz-linux
initrd  /initramfs-linux.img
options root=UUID=$ROOT_UUID rw quiet
ENTRY

umount -R /mnt
echo "[8/8] tamam. Yeniden başlatın (reboot); 'babel' kullanıcısıyla giriş yapın."
echo "  Samba paylaşımı için parola: sudo smbpasswd -a babel"
`;

const NFT_CONF = `#!/usr/sbin/nft -f
# BabelOS varsayılan güvenlik duvarı — nftables (input drop, output accept).
# Ağa açılan portlar: 22/tcp (sshd) + 445/tcp (smbd). DNS yanıtları ve diğer
# giden bağlantılar conntrack ile kabul edilir; yalnız kaynak portuna güvenilmez.
flush ruleset

table inet filter {
  chain input {
    type filter hook input priority filter; policy drop;
    iif "lo" accept
    ct state established,related accept
    ct state invalid drop
    # l4proto, uzantı başlıklı ICMPv6'yı da (ör. MLD sorguları) eşleştirir.
    meta l4proto { icmp, icmpv6 } accept
    udp sport 67 udp dport 68 accept
    ip6 saddr fe80::/10 udp sport 547 udp dport 546 accept
    udp dport 5353 accept
    tcp dport { 22, 445 } accept
  }

  chain forward {
    type filter hook forward priority filter; policy drop;
  }

  chain output {
    type filter hook output priority filter; policy accept;
  }
}
`

const BABELD_PY = `#!/usr/bin/env python3
"""
babeld — BabelOS yapay zeka daemon'u v1
========================================
127.0.0.1:1777 üzerinde HTTP + WebSocket API sunar. Sıra:
  1) ollama  (yerel, ücretsiz, çevrimdışı)
  2) openai-uyumlu (Groq / OpenRouter :free — ücretsiz anahtarla)
  3) nucleus (gömülü deterministik motor — her koşulda çalışır)

v1 özellikleri:
  * WebSocket akış: GET /v1/stream — token delta olayları (RFC6455)
  * Araç çağrısı (tool calling): salt-okunur list_dir / read_file,
    kök dizin (--root) hapsinde; sağlayıcı tool_calls döngüsü
  * Dosya bağlamı: messages yanında "files" — kök dizine kilitli,
    boyut sınırlı dosyalar system mesajı olarak enjekte edilir

Erişim (yalnız bu kullanıcı):
  * Yalnız loopback Host başlığı kabul edilir (DNS rebinding reddi).
  * Web sayfaları (http/https Origin) reddedilir; yalnız file:// kabuğu (null).
  * /health dışındaki her istek oturum belirteci ister (X-Babel-Token).
    Belirteç $XDG_RUNTIME_DIR/babeld.token dosyasında, 0600 izinle tutulur.

Bağımlılık: sadece Python 3 standart kütüphanesi.
"""
import argparse, ast, base64, hashlib, hmac, json, operator, os, secrets, signal, stat, time, urllib.parse, urllib.request, urllib.error, subprocess, shutil, threading, uuid, re, tempfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PROVIDER_ORDER = ["ollama", "openai", "nucleus"]
OLLAMA_HOST = "http://127.0.0.1:11434"
OPENAI_BASE = ""
OPENAI_KEY = ""
MODEL = {"ollama": "llama3.2", "openai": "llama-3.3-70b-versatile"}
ROOT = os.path.realpath(os.path.expanduser(os.environ.get("HOME", "/")))
CLAM_DB_DIR = os.path.realpath(os.environ.get("CLAMAV_DB_DIR", "/var/lib/clamav"))
LOG = []
WINE_TASKS = {}
WINE_TASK_LOCK = threading.Lock()
CLAM_SCAN_LOCK = threading.Lock()
QUARANTINE_LOCK = threading.Lock()
WINE_LAST_START = 0.0
VERSION = "1.0.0"
MAX_FILE_BYTES = 32000
MAX_FILES = 8
MAX_TOOL_ROUNDS = 3
WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
TOKEN = ""
MAX_CHAT_BYTES = 1 << 20
DRAIN_BYTES = 32 << 20  # boyutu aşan (kimliği doğrulanmış) istekte okunup atılan en çok gövde
MAX_CONFIG_BYTES = 16 * 1024
WS_MAX_MESSAGE = 1 << 20
STORE_PROXY_HOSTS = ("apps.microsoft.com", "play.google.com", "chromewebstore.google.com",
                     "github.com", "www.microsoft.com")


def log(msg):
    line = time.strftime("[%H:%M:%S] ") + msg
    LOG.append(line)
    LOG[:] = LOG[-200:]
    print(line, flush=True)


def http_json(url, payload=None, headers=None, timeout=60):
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(url, data=data, headers=headers or {"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode())


# ------------------------------------------------------------------ yol hapsi
def resolve_path(p):
    """Yolu --root içinde çöz; kök dışına çıkış PermissionError."""
    p = str(p if p is not None else ".")
    full = os.path.realpath(p) if os.path.isabs(p) else os.path.realpath(os.path.join(ROOT, p))
    if full != ROOT and not full.startswith(ROOT + os.sep):
        raise PermissionError("kök dizin dışında: " + p)
    return full


# ------------------------------------------------------------------ araçlar
def list_dir(path=".", max_entries=200):
    d = resolve_path(path)
    if not os.path.isdir(d):
        raise NotADirectoryError(str(path))
    entries = sorted(os.listdir(d))[:max_entries]
    out = []
    for e in entries:
        out.append(e + ("/" if os.path.isdir(os.path.join(d, e)) else ""))
    return "\\n".join(out) if out else "(boş dizin)"


def read_file(path, max_bytes=MAX_FILE_BYTES):
    full = resolve_path(path)
    if not os.path.isfile(full):
        raise FileNotFoundError(str(path))
    cap = max(1, min(int(max_bytes or MAX_FILE_BYTES), 200000))
    with open(full, encoding="utf-8", errors="replace") as f:
        data = f.read(cap)
    if len(data) == cap:
        data += "\\n... (kırpıldı)"
    return data


TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "list_dir",
            "description": "Bir dizindeki dosya ve klasörleri listeler (kök dizinle sınırlı).",
            "parameters": {
                "type": "object",
                "properties": {"path": {"type": "string", "description": "Kök dizine göreli yol; . kökün kendisi"}},
                "required": ["path"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "read_file",
            "description": "Bir dosyanın metin içeriğini okur (kök dizinle sınırlı, boyut sınırlı).",
            "parameters": {
                "type": "object",
                "properties": {
                    "path": {"type": "string", "description": "Kök dizine göreli yol"},
                    "max_bytes": {"type": "integer", "description": "Üst okuma sınırı (varsayılan 32000)"},
                },
                "required": ["path"],
            },
        },
    },
]


def execute_tool(name, args):
    args = args or {}
    if name == "list_dir":
        return list_dir(args.get("path", "."))
    if name == "read_file":
        return read_file(args.get("path", ""), args.get("max_bytes"))
    raise ValueError("bilinmeyen araç: " + str(name))


def tool_messages(tool_calls):
    out = []
    for tc in tool_calls:
        fn = tc.get("function") or {}
        name = fn.get("name", "")
        args = fn.get("arguments") or {}
        if isinstance(args, str):
            try:
                args = json.loads(args) if args.strip() else {}
            except Exception:
                args = {"_raw": args}
        try:
            res = execute_tool(name, args)
        except Exception as e:
            res = "HATA: " + str(e)
        log("araç " + name + " → " + str(len(res)) + " bayt")
        out.append({
            "role": "tool",
            "content": res,
            "tool_call_id": tc.get("id") or name,
            "tool_name": name,
        })
    return out


# ------------------------------------------------------------------ dosya bağlamı
def build_file_context(files):
    blocks = []
    for f in list(files or [])[:MAX_FILES]:
        try:
            full = resolve_path(f)
            if not os.path.isfile(full):
                blocks.append("Dosya: " + str(f) + "\\n(yok)")
                continue
            with open(full, encoding="utf-8", errors="replace") as fh:
                data = fh.read(MAX_FILE_BYTES)
            blocks.append("Dosya: " + str(f) + "\\n" + data)
        except Exception as e:
            blocks.append("Dosya: " + str(f) + "\\n(okunamadı: " + str(e) + ")")
    return "\\n\\n".join(blocks)


def prep(messages, files):
    msgs = list(messages or [])
    if files:
        ctx = build_file_context(files)
        if ctx:
            msgs = [{"role": "system", "content": "Bağlam dosyaları:\\n\\n" + ctx}] + msgs
    return msgs


# ------------------------------------------------------------------ sağlayıcılar
def run_round(name, messages, tools):
    """Tek tur: (içerik, tool_calls). Ağ tabanlı sağlayıcılar için."""
    if name == "ollama":
        payload = {"model": MODEL["ollama"], "messages": messages, "stream": False}
        if tools:
            payload["tools"] = TOOLS
        out = http_json(OLLAMA_HOST + "/api/chat", payload)
        m = out.get("message", {}) or {}
        return m.get("content") or "", list(m.get("tool_calls") or [])
    if name == "openai":
        headers = {"Content-Type": "application/json"}
        if OPENAI_KEY:
            headers["Authorization"] = "Bearer " + OPENAI_KEY
        payload = {"model": MODEL["openai"], "messages": messages, "stream": False}
        if tools:
            payload["tools"] = TOOLS
        out = http_json(OPENAI_BASE.rstrip("/") + "/chat/completions", payload, headers=headers)
        m = (out["choices"][0].get("message") or {})
        return m.get("content") or "", list(m.get("tool_calls") or [])
    raise ValueError("çevrimiçi olmayan sağlayıcı: " + str(name))


def parse_ollama_stream(lines, on_delta):
    """NDJSON çizgilerinden (içerik, tool_calls) üretir."""
    content = ""
    tcs = {}
    for raw in lines:
        line = raw.decode(errors="replace").strip() if isinstance(raw, (bytes, bytearray)) else str(raw).strip()
        if not line:
            continue
        try:
            obj = json.loads(line)
        except Exception:
            continue
        msg = obj.get("message") or {}
        c = msg.get("content") or ""
        if c:
            content += c
            on_delta(c)
        for i, tc in enumerate(msg.get("tool_calls") or []):
            tcs[len(tcs) + i] = tc
    return content, [tcs[k] for k in sorted(tcs)]


def parse_openai_sse(lines, on_delta):
    """SSE 'data: ...' çizgilerinden (içerik, tool_calls) üretir."""
    content = ""
    tcs = {}
    for raw in lines:
        line = raw.decode(errors="replace").strip() if isinstance(raw, (bytes, bytearray)) else str(raw).strip()
        if not line.startswith("data:"):
            continue
        data = line[5:].strip()
        if data == "[DONE]":
            break
        try:
            obj = json.loads(data)
        except Exception:
            continue
        for ch in obj.get("choices") or []:
            d = ch.get("delta") or {}
            c = d.get("content") or ""
            if c:
                content += c
                on_delta(c)
            for tc in d.get("tool_calls") or []:
                i = tc.get("index", len(tcs))
                slot = tcs.setdefault(i, {"id": "", "type": "function", "function": {"name": "", "arguments": ""}})
                if tc.get("id"):
                    slot["id"] = tc["id"]
                fn = tc.get("function") or {}
                if fn.get("name"):
                    slot["function"]["name"] = fn["name"]
                if fn.get("arguments"):
                    slot["function"]["arguments"] += fn["arguments"]
    return content, [tcs[k] for k in sorted(tcs)]


def stream_round(name, messages, tools, on_delta):
    """Tek tur akışlı: (içerik, tool_calls)."""
    if name == "nucleus":
        t = nucleus(messages)
        if t:
            on_delta(t)
        return t, []
    if name == "ollama":
        payload = {"model": MODEL["ollama"], "messages": messages, "stream": True}
        if tools:
            payload["tools"] = TOOLS
        req = urllib.request.Request(OLLAMA_HOST + "/api/chat", data=json.dumps(payload).encode(),
                                     headers={"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=120) as r:
            return parse_ollama_stream(r, on_delta)
    if name == "openai":
        headers = {"Content-Type": "application/json"}
        if OPENAI_KEY:
            headers["Authorization"] = "Bearer " + OPENAI_KEY
        payload = {"model": MODEL["openai"], "messages": messages, "stream": True}
        if tools:
            payload["tools"] = TOOLS
        req = urllib.request.Request(OPENAI_BASE.rstrip("/") + "/chat/completions",
                                     data=json.dumps(payload).encode(), headers=headers)
        with urllib.request.urlopen(req, timeout=120) as r:
            return parse_openai_sse(r, on_delta)
    raise ValueError("çevrimiçi olmayan sağlayıcı: " + str(name))


# ------------------------------------------------------------------ güvenli aritmetik
MATH_OPS = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul, ast.Div: operator.truediv,
            ast.FloorDiv: operator.floordiv, ast.Mod: operator.mod, ast.Pow: operator.pow}


def math_expression(text):
    """Mesajın TAMAMI aritmetik ifadeyse onu döndürür; "notlar-2026.md" gibi metinler None."""
    t = re.sub(r"^\\s*(?:hesapla|calculate|calc)\\b\\s*:?", "", text, flags=re.I)
    t = re.sub(r"(?:=|\\?|kaç(?:\\s+eder)?)\\s*\\??\\s*$", "", t.strip(), flags=re.I).strip()
    if not t or len(t) > 200 or not re.fullmatch(r"[0-9+\\-*/%().\\s]+", t):
        return None
    return t if re.search(r"[0-9)]\\s*[+\\-*/%]", t) else None


def safe_math(expr):
    """eval yok: yalnız sayılar ve temel operatörler; sonuç boyutu sınırlı."""
    def ev(node):
        if isinstance(node, ast.Constant) and type(node.value) in (int, float):
            return node.value
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):
            v = ev(node.operand)
            return -v if isinstance(node.op, ast.USub) else v
        if isinstance(node, ast.BinOp) and type(node.op) in MATH_OPS:
            a, b = ev(node.left), ev(node.right)
            if isinstance(node.op, ast.Pow) and isinstance(a, int) and isinstance(b, int) and a.bit_length() * abs(b) > 4096:
                raise ValueError("sonuç çok büyük")
            r = MATH_OPS[type(node.op)](a, b)
            if isinstance(r, int) and r.bit_length() > 4096:
                raise ValueError("sonuç çok büyük")
            return r
        raise ValueError("desteklenmeyen ifade")
    return ev(ast.parse(expr, mode="eval").body)


def nucleus(messages):
    """Ağ yoksa bile çalışan deterministik motor; dosya araçlarını da yönetir."""
    last = next((m.get("content") or "" for m in reversed(messages) if m.get("role") == "user"), "")
    expr = math_expression(last)
    if expr:
        try:
            return str(safe_math(expr))
        except (ValueError, SyntaxError, ZeroDivisionError, OverflowError, RecursionError) as e:
            return "Hesaplanamadı: " + str(e)
    low = last.lower().strip()
    if any(k in low for k in ("listele", "dosyaları göster", "klasörde ne var", "hangi dosya")):
        try:
            return "Dizin listesi:\\n" + list_dir(".")
        except Exception as e:
            return "Dizin listelenemedi: " + str(e)
    if low.startswith("oku ") or low.startswith("read "):
        p = last.split(None, 1)[1].strip().strip("\\"'")
        try:
            return read_file(p)
        except Exception as e:
            return "Dosya okunamadı: " + str(e)
    if any(k in low for k in ("iso", "kurulum", "derle")):
        return ("BabelOS ISO'su: sudo ./build.sh → out/babelos-0.12.1-x86_64.iso\\n"
                "Kurulum devre dışı: gerçek disklerde kullanmayın.")
    if any(k in low for k in ("kod", "fonksiyon", "python", "javascript")):
        return ("def grupla(liste, anahtar):\\n"
                "    from collections import defaultdict\\n"
                "    d = defaultdict(list)\\n"
                "    [d[x[anahtar]].append(x) for x in liste]\\n"
                "    return dict(d)")
    return ("Yerel Nucleus motoru çalışıyor (bulut sağlayıcı kapalı). "
            "Ollama'yı başlatın: 'ollama serve' + 'ollama pull llama3.2'.")


def answer(messages, files=None, tools=True):
    """HTTP /v1/chat — araç döngülü, bağlam dosyalı yanıt."""
    errors = {}
    base = prep(messages, files)
    for name in PROVIDER_ORDER:
        if name == "openai" and not OPENAI_BASE:
            continue
        try:
            t0 = time.time()
            pm = list(base)
            content = ""
            if name == "nucleus":
                content = nucleus(pm)
            else:
                for _ in range(MAX_TOOL_ROUNDS):
                    content, tcs = run_round(name, pm, tools)
                    if not tcs:
                        break
                    pm.append({"role": "assistant", "content": content or "", "tool_calls": tcs})
                    pm.extend(tool_messages(tcs))
            log("sağlayıcı=" + name + " süresi=" + ("%.2f" % (time.time() - t0)) + "s")
            return {"text": content, "provider": name, "ms": int((time.time() - t0) * 1000)}
        except Exception as e:
            errors[name] = str(e)
            log("hata " + name + ": " + str(e))
    return {"text": nucleus(base), "provider": "nucleus", "errors": errors}


def stream_answer(messages, files=None, tools=True, on_delta=None):
    """WebSocket /v1/stream — delta olayları üreten sürüm."""
    on_delta = on_delta or (lambda t: None)
    errors = {}
    base = prep(messages, files)
    for name in PROVIDER_ORDER:
        if name == "openai" and not OPENAI_BASE:
            continue
        try:
            t0 = time.time()
            pm = list(base)
            content = ""
            for _ in range(MAX_TOOL_ROUNDS):
                content, tcs = stream_round(name, pm, tools, on_delta)
                if not tcs:
                    break
                pm.append({"role": "assistant", "content": content or "", "tool_calls": tcs})
                pm.extend(tool_messages(tcs))
            log("akış sağlayıcı=" + name + " süresi=" + ("%.2f" % (time.time() - t0)) + "s")
            res = {"text": content, "provider": name, "ms": int((time.time() - t0) * 1000)}
            if errors:
                res["errors"] = errors
            return res
        except Exception as e:
            errors[name] = str(e)
            log("hata " + name + ": " + str(e))
    t = nucleus(base)
    on_delta(t)
    res = {"text": t, "provider": "nucleus", "errors": errors}
    return res


# ------------------------------------------------------------------ WebSocket (RFC6455)
def ws_handshake(handler):
    key = handler.headers.get("Sec-WebSocket-Key")
    if not key:
        handler._send(400, {"error": "eksik Sec-WebSocket-Key"})
        return False
    accept = base64.b64encode(hashlib.sha1((key + WS_GUID).encode()).digest()).decode()
    handler.send_response(101)
    handler.send_header("Upgrade", "websocket")
    handler.send_header("Connection", "Upgrade")
    handler.send_header("Sec-WebSocket-Accept", accept)
    handler.end_headers()
    handler.wfile.flush()
    return True


def ws_recv(handler, maxlen=1 << 20):
    hdr = handler.rfile.read(2)
    if len(hdr) < 2:
        return None
    fin = bool(hdr[0] & 0x80)
    op = hdr[0] & 0x0F
    masked = bool(hdr[1] & 0x80)
    ln = hdr[1] & 0x7F
    if ln == 126:
        b = handler.rfile.read(2)
        if len(b) < 2:
            return None
        ln = int.from_bytes(b, "big")
    elif ln == 127:
        b = handler.rfile.read(8)
        if len(b) < 8:
            return None
        ln = int.from_bytes(b, "big")
    if ln > maxlen:
        raise ValueError("çok büyük kare: " + str(ln))
    mask = handler.rfile.read(4) if masked else None
    payload = handler.rfile.read(ln) if ln else b""
    if mask:
        payload = bytes(payload[i] ^ mask[i % 4] for i in range(len(payload)))
    return fin, op, payload


def ws_send(handler, op, payload):
    body = bytearray([0x80 | op])
    n = len(payload)
    if n < 126:
        body.append(n)
    elif n < 65536:
        body.append(126)
        body += n.to_bytes(2, "big")
    else:
        body.append(127)
        body += n.to_bytes(8, "big")
    body += payload
    handler.wfile.write(bytes(body))
    handler.wfile.flush()


def ws_serve(handler):
    buf = b""
    while True:
        fr = ws_recv(handler)
        if fr is None:
            return
        fin, op, payload = fr
        if op == 8:  # close
            ws_send(handler, 8, payload[:125])
            return
        if op == 9:  # ping
            ws_send(handler, 10, payload)
            continue
        if op == 10:  # pong
            continue
        if op in (1, 2):
            buf = payload
        elif op == 0:  # continuation
            buf += payload
        else:
            continue
        if len(buf) > WS_MAX_MESSAGE:
            ws_send(handler, 8, (1009).to_bytes(2, "big"))
            return
        if not fin:
            continue
        try:
            msg = json.loads(buf.decode("utf-8"))
        except Exception:
            ws_send(handler, 1, json.dumps({"type": "error", "message": "geçersiz JSON"}).encode())
            buf = b""
            continue
        buf = b""
        typ = msg.get("type", "chat")
        if typ == "ping":
            ws_send(handler, 1, json.dumps({"type": "pong"}).encode())
            continue
        if typ != "chat":
            ws_send(handler, 1, json.dumps({"type": "error", "message": "bilinmeyen mesaj türü"}).encode())
            continue

        def on_delta(t):
            ws_send(handler, 1, json.dumps({"type": "delta", "text": t}, ensure_ascii=False).encode())

        try:
            res = stream_answer(msg.get("messages", []), msg.get("files"), msg.get("tools", True), on_delta)
            ws_send(handler, 1, json.dumps({"type": "done", **res}, ensure_ascii=False).encode())
        except Exception as e:
            ws_send(handler, 1, json.dumps({"type": "error", "message": str(e)}, ensure_ascii=False).encode())


def start_wine_install():
    """Run only the fixed, root-owned installer through pkexec."""
    global WINE_LAST_START
    with WINE_TASK_LOCK:
        now = time.time()
        if now - WINE_LAST_START < 15:
            return None, "rate_limited"
        if any(t["state"] in ("authorizing", "installing") for t in WINE_TASKS.values()):
            return None, "already_running"
        task_id = uuid.uuid4().hex
        WINE_LAST_START = now
        WINE_TASKS[task_id] = {"id": task_id, "state": "authorizing", "log": ["Yetki onayı bekleniyor…"], "exitCode": None}
        # Keep only a small in-memory history.
        for old_id in list(WINE_TASKS)[:-20]:
            WINE_TASKS.pop(old_id, None)

    def work():
        try:
            proc = subprocess.Popen(
                ["/usr/bin/pkexec", "/usr/local/libexec/babelos-wine-install"],
                stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT, text=True, bufsize=1,
                env={"PATH": "/usr/bin:/bin", "LANG": os.environ.get("LANG", "C.UTF-8")})
            pacman_started = threading.Event()
            def collect_output():
                if not proc.stdout:
                    return
                for line in proc.stdout:
                    text = line.rstrip()[:500]
                    if not text:
                        continue
                    with WINE_TASK_LOCK:
                        if task_id in WINE_TASKS:
                            if text.startswith(":: "):
                                pacman_started.set()
                                WINE_TASKS[task_id]["state"] = "installing"
                            entries = WINE_TASKS[task_id]["log"]
                            entries.append(text)
                            WINE_TASKS[task_id]["log"] = entries[-40:]
            reader = threading.Thread(target=collect_output, daemon=True)
            reader.start()
            auth_deadline = time.time() + 180
            while proc.poll() is None and not pacman_started.wait(0.5):
                if time.time() >= auth_deadline:
                    proc.terminate()
                    break
            try:
                code = proc.wait(timeout=5) if proc.poll() is None else proc.returncode
            except subprocess.TimeoutExpired:
                proc.kill()
                code = proc.wait()
            reader.join(timeout=2)
            if code is None:
                code = 124
            with WINE_TASK_LOCK:
                if task_id in WINE_TASKS:
                    WINE_TASKS[task_id]["exitCode"] = code
                    WINE_TASKS[task_id]["state"] = "succeeded" if code == 0 else ("cancelled" if code == 126 else "failed")
                    WINE_TASKS[task_id]["log"].append("Kurulum tamamlandı." if code == 0 else "Yetki reddedildi veya kurulum başarısız oldu.")
        except Exception as exc:
            with WINE_TASK_LOCK:
                if task_id in WINE_TASKS:
                    WINE_TASKS[task_id]["state"] = "failed"
                    WINE_TASKS[task_id]["log"].append("Yetkili kurulum başlatılamadı: " + str(exc)[:300])

    threading.Thread(target=work, daemon=True).start()
    return task_id, None


def scan_with_clamav(target):
    """Run only the fixed scanner command; fail closed for absent/stale signatures."""
    executable = shutil.which("clamscan")
    if not executable:
        return None, "ClamAV kurulu değil"
    try:
        dbfiles = [os.path.join(CLAM_DB_DIR, n) for n in os.listdir(CLAM_DB_DIR)
                   if n.endswith((".cvd", ".cld")) and os.path.isfile(os.path.join(CLAM_DB_DIR, n))]
        newest = max((os.path.getmtime(p) for p in dbfiles), default=0)
    except OSError:
        newest = 0
    if not newest or time.time() - newest > 7 * 86400:
        return None, "İmza veritabanı yok veya 7 günden eski; önce güncelleyin"
    if not CLAM_SCAN_LOCK.acquire(blocking=False):
        return {"state": "error", "error": "başka bir tarama sürüyor"}, None
    try:
        try:
            result = subprocess.run([executable, "--recursive", "--infected", "--no-summary",
                                     "--max-filesize=20M", "--max-scansize=100M", "--max-files=5000",
                                     "--max-recursion=10", "--alert-exceeds-max", "--", target],
                                    capture_output=True, text=True, timeout=180, check=False)
        except subprocess.TimeoutExpired:
            return {"state": "error", "error": "tarama 180 saniye sınırını aştı"}, None
        except OSError:
            return {"state": "error", "error": "ClamAV başlatılamadı"}, None
        output = (result.stdout + result.stderr)[-8000:]
        incomplete = "WARNING:" in output or "ERROR:" in output
        state = "error" if incomplete or result.returncode not in (0, 1) else "clean" if result.returncode == 0 else "detected"
        return {"state": state, "exitCode": result.returncode, "output": output}, None
    finally:
        CLAM_SCAN_LOCK.release()


def quarantine_root():
    requested = os.path.join(ROOT, ".local", "share", "babelos", "quarantine")
    os.makedirs(requested, mode=0o700, exist_ok=True)
    if os.path.islink(requested) or not os.path.isdir(requested):
        raise PermissionError("karantina dizini güvenli değil")
    root = os.path.realpath(requested)
    if os.path.commonpath([ROOT, root]) != ROOT:
        raise PermissionError("karantina yolu kullanıcı kökünün dışında")
    os.chmod(root, 0o700)
    return root


def list_quarantined():
    base = os.path.join(ROOT, ".local", "share", "babelos", "quarantine")
    try:
        if not os.path.isdir(base) or os.path.islink(base) or os.path.commonpath([ROOT, os.path.realpath(base)]) != ROOT:
            return []
    except (OSError, ValueError):
        return []
    records = []
    for name in sorted(os.listdir(base)):
        if not re.fullmatch(r"[0-9a-f]{32}\\.json", name):
            continue
        qid = name[:-5]
        try:
            with open(os.path.join(base, name), "r", encoding="utf-8") as f:
                record = json.load(f)
            payload = os.path.join(base, qid + ".qtn")
            pst = os.lstat(payload)
            if not isinstance(record, dict) or not os.path.isfile(payload) or os.path.islink(payload):
                continue
            records.append({"id": qid, "name": os.path.basename(record.get("originalPath", "quarantined file")),
                            "storedAt": record.get("storedAt", ""), "size": record.get("size", 0),
                            "sha256": record.get("sha256", "")})
        except (OSError, ValueError, TypeError):
            continue
    return records[-100:]


def quarantine_detected_file(target):
    if not QUARANTINE_LOCK.acquire(blocking=False):
        return None, "başka bir karantina işlemi sürüyor"
    try:
        try:
            before = os.lstat(target)
            if not os.path.isfile(target) or os.path.islink(target) or before.st_nlink != 1:
                return None, "yalnızca tek bağlantılı normal dosyalar karantinaya alınabilir"
            if before.st_size > 20 * 1024 * 1024:
                return None, "dosya 20 MiB karantina sınırını aşıyor"
            digest = hashlib.sha256()
            fd = os.open(target, os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0))
            with os.fdopen(fd, "rb") as f:
                while True:
                    chunk = f.read(1024 * 1024)
                    if not chunk:
                        break
                    digest.update(chunk)
            hashed = os.lstat(target)
            if (before.st_dev, before.st_ino, before.st_size, before.st_mtime_ns) != (hashed.st_dev, hashed.st_ino, hashed.st_size, hashed.st_mtime_ns):
                return None, "dosya tarama sırasında değişti; yeniden tarayın"
            scan, error = scan_with_clamav(target)
            if error:
                return None, error
            after_scan = os.lstat(target)
            if (before.st_dev, before.st_ino, before.st_size, before.st_mtime_ns) != (after_scan.st_dev, after_scan.st_ino, after_scan.st_size, after_scan.st_mtime_ns):
                return None, "dosya tarama sırasında değişti; yeniden tarayın"
            if scan.get("state") != "detected":
                return {"state": scan.get("state"), "output": scan.get("output", "")}, None
            base = quarantine_root()
            if os.stat(base).st_dev != before.st_dev:
                return None, "karantina hedefi farklı dosya sisteminde; atomik taşıma yapılamaz"
            qid = uuid.uuid4().hex
            payload = os.path.join(base, qid + ".qtn")
            manifest = os.path.join(base, qid + ".json")
            record = {"originalPath": os.path.relpath(target, ROOT), "mode": before.st_mode & 0o777,
                      "mtimeNs": before.st_mtime_ns, "size": before.st_size, "sha256": digest.hexdigest(),
                      "storedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}
            os.rename(target, payload)
            moved = os.lstat(payload)
            if not os.path.isfile(payload) or os.path.islink(payload) or (moved.st_dev, moved.st_ino) != (before.st_dev, before.st_ino):
                try: os.rename(payload, target)
                except OSError: pass
                return None, "dosya güvenli biçimde taşınamadı"
            try:
                fd, temp = tempfile.mkstemp(prefix=qid + ".", suffix=".tmp", dir=base)
                os.fchmod(fd, 0o600)
                with os.fdopen(fd, "w", encoding="utf-8") as f:
                    json.dump(record, f, ensure_ascii=False)
                    f.flush(); os.fsync(f.fileno())
                os.replace(temp, manifest)
            except Exception:
                try: os.rename(payload, target)
                except OSError: pass
                raise
            return {"state": "quarantined", "id": qid, "name": os.path.basename(target)}, None
        except (OSError, ValueError) as exc:
            return None, str(exc)[:300]
    finally:
        QUARANTINE_LOCK.release()


def restore_quarantined_file(qid):
    if not re.fullmatch(r"[0-9a-f]{32}", qid):
        return None, "geçersiz karantina kimliği"
    base = os.path.join(ROOT, ".local", "share", "babelos", "quarantine")
    manifest = os.path.join(base, qid + ".json")
    payload = os.path.join(base, qid + ".qtn")
    try:
        with open(manifest, "r", encoding="utf-8") as f:
            record = json.load(f)
        rel = record.get("originalPath") if isinstance(record, dict) else None
        if not isinstance(rel, str) or not rel or os.path.isabs(rel) or ".." in rel.split(os.sep):
            return None, "karantina kaydı geçersiz"
        target = os.path.realpath(os.path.join(ROOT, rel))
        parent = os.path.realpath(os.path.dirname(target))
        if os.path.commonpath([ROOT, target]) != ROOT or os.path.commonpath([ROOT, parent]) != ROOT:
            return None, "özgün yol kullanıcı kökünün dışında"
        pst = os.lstat(payload)
        if not os.path.isfile(payload) or os.path.islink(payload) or pst.st_size != int(record.get("size", -1)):
            return None, "karantina içeriği güvenli değil"
        digest = hashlib.sha256()
        with open(payload, "rb") as f:
            for chunk in iter(lambda: f.read(1024 * 1024), b""):
                digest.update(chunk)
        if digest.hexdigest() != record.get("sha256"):
            return None, "karantina içeriği özeti uyuşmuyor; geri yükleme reddedildi"
        if os.path.lexists(target):
            return None, "özgün konumda dosya var; üzerine yazılmadı"
        if os.stat(parent).st_dev != pst.st_dev:
            return None, "geri yükleme hedefi farklı dosya sisteminde"
        # link() is an atomic no-overwrite install on the same filesystem.
        os.link(payload, target, follow_symlinks=False)
        os.unlink(payload)
        os.chmod(target, int(record.get("mode", 0o600)) & 0o777)
        try: os.utime(target, ns=(int(record.get("mtimeNs", 0)), int(record.get("mtimeNs", 0))))
        except (OSError, ValueError): pass
        os.unlink(manifest)
        return {"state": "restored", "name": os.path.basename(target), "warning": True}, None
    except (OSError, ValueError, TypeError) as exc:
        return None, str(exc)[:300]


def operate_block_device(device, action):
    """Mount/unmount one enumerated partition through the user's polkit-authorized UDisks session."""
    if action not in ("mount", "unmount") or not isinstance(device, str) or len(device) > 256:
        return None, "geçersiz işlem veya aygıt"
    if not re.fullmatch(r"/dev/(?:sd[a-z]+[0-9]+|nvme[0-9]+n[0-9]+p[0-9]+|mmcblk[0-9]+p[0-9]+|vd[a-z]+[0-9]+)", device):
        return None, "yalnız doğrudan bölüm aygıtı kabul edilir"
    inventory, inventory_error = list_block_devices()
    if inventory_error:
        return None, inventory_error
    partition = next((row for row in inventory["devices"] if row.get("path") == device and row.get("type") == "part"), None)
    if not partition:
        return None, "bölüm envanterde bulunamadı"
    mounts = partition.get("mountpoints") or []
    if action == "mount" and mounts:
        return None, "bölüm zaten bağlı"
    if action == "unmount" and not mounts:
        return None, "bölüm bağlı değil"
    if action == "unmount" and any(not (mount.startswith("/run/media/") or mount.startswith("/media/")) for mount in mounts):
        return None, "yalnız çıkarılabilir medya bağlama noktaları BabelOS üzerinden ayrılabilir"
    executable = shutil.which("udisksctl")
    if not executable:
        return None, "udisksctl kullanılamıyor"
    args = [executable, action, "--block-device", device]
    try:
        proc = subprocess.run(args, capture_output=True, text=True, timeout=30, check=False)
    except (OSError, subprocess.TimeoutExpired):
        return None, "UDisks işlemi başarısız veya zaman aşımına uğradı"
    if proc.returncode != 0:
        message = (proc.stderr or proc.stdout or "UDisks işlemi reddedildi").strip()[:300]
        return None, message
    if action == "mount":
        match = re.search(r" at (/.+?)(?:[.]|$)", proc.stdout or "")
        return {"state": "mounted", "device": device, "mountpoint": match.group(1) if match else None}, None
    return {"state": "unmounted", "device": device}, None


SEARCH_SKIP_DIRS = {"node_modules", "__pycache__", ".venv", "venv", "target", ".tox", ".npm"}
SEARCH_MAX_DEPTH = 6
SEARCH_MAX_VISITED = 30000
SEARCH_MAX_RESULTS = 40


def search_host_files(query, root_param=""):
    """Kullanıcı ev dizini altında ada göre sınırlı dosya araması (Başlat).

    Kök yalnız ev dizininin kendisi ya da altı olabilir (realpath ile);
    gizli dizinler, ağır geliştirici dizinleri ve sembolik bağlar atlanır,
    bağlantılar izlenmez. Sonuçlar üst sınırlarla kesilir. Salt-okunur.
    """
    home = os.path.realpath(os.path.expanduser("~"))
    root = home
    if root_param:
        cand = os.path.realpath(os.path.expanduser(root_param))
        if cand != home and not cand.startswith(home + os.sep):
            return None, "arama kökü yalnız kullanıcı dizini altında olabilir"
        root = cand
    q = (query or "").strip().casefold()
    items = []
    if not q or not os.path.isdir(root):
        return {"source": "host", "root": root, "items": items}, None
    visited = 0
    exhausted = False
    for dirpath, dirnames, filenames in os.walk(root, topdown=True, followlinks=False):
        rel_dir = os.path.relpath(dirpath, root)
        depth = 0 if rel_dir == "." else rel_dir.count(os.sep) + 1
        dirnames[:] = [d for d in dirnames
                       if not d.startswith(".") and d not in SEARCH_SKIP_DIRS
                       and not os.path.islink(os.path.join(dirpath, d))]
        if depth >= SEARCH_MAX_DEPTH:
            dirnames[:] = []
        for name in list(dirnames) + list(filenames):
            visited += 1
            if visited > SEARCH_MAX_VISITED or len(items) >= SEARCH_MAX_RESULTS:
                exhausted = True
                break
            full = os.path.join(dirpath, name)
            if os.path.islink(full):
                continue
            if q not in name.casefold():
                continue
            try:
                size = os.lstat(full).st_size
            except OSError:
                size = 0
            items.append({"name": name, "path": full,
                          "relative": os.path.relpath(full, home),
                          "isDir": os.path.isdir(full), "size": size})
        if exhausted:
            break
    return {"source": "host", "root": root, "items": items}, None


def list_block_devices():
    """Read-only inventory of disks and partitions; never mounts or modifies them."""
    executable = shutil.which("lsblk")
    if not executable:
        return None, "lsblk kullanılamıyor"
    try:
        proc = subprocess.run(
            [executable, "--json", "--bytes", "--paths", "--output",
             "NAME,PATH,TYPE,SIZE,FSTYPE,LABEL,MOUNTPOINTS,MODEL,RM,RO"],
            capture_output=True, text=True, timeout=5, check=False,
        )
        if proc.returncode != 0:
            return None, "blok aygıt envanteri alınamadı"
        payload = json.loads(proc.stdout)
        devices = []
        def flatten(rows):
            if not isinstance(rows, list):
                return
            for row in rows:
                if not isinstance(row, dict):
                    continue
                kind = row.get("type")
                if kind in ("disk", "part"):
                    raw_mounts = row.get("mountpoints") or row.get("mountpoint") or []
                    if isinstance(raw_mounts, str):
                        raw_mounts = [raw_mounts]
                    mounts = [m for m in raw_mounts if isinstance(m, str) and m][:8] if isinstance(raw_mounts, list) else []
                    size = row.get("size") if isinstance(row.get("size"), int) and row.get("size") >= 0 else None
                    used = available = None
                    if mounts:
                        try:
                            stat = os.statvfs(mounts[0])
                            available = stat.f_bavail * stat.f_frsize
                            used = max(0, stat.f_blocks * stat.f_frsize - stat.f_bfree * stat.f_frsize)
                        except OSError:
                            pass
                    devices.append({
                        "name": str(row.get("name") or "")[:128],
                        "path": str(row.get("path") or row.get("name") or "")[:256],
                        "type": kind,
                        "size": size,
                        "filesystem": str(row.get("fstype") or "")[:64],
                        "label": str(row.get("label") or "")[:128],
                        "model": str(row.get("model") or "")[:160],
                        "mountpoints": mounts,
                        "removable": str(row.get("rm") or "0") == "1",
                        "readOnly": str(row.get("ro") or "0") == "1",
                        "used": used,
                        "available": available,
                    })
                flatten(row.get("children"))
        flatten(payload.get("blockdevices") if isinstance(payload, dict) else None)
        return {"source": "host", "devices": devices}, None
    except (OSError, subprocess.TimeoutExpired, ValueError, TypeError):
        return None, "blok aygıt envanteri okunamadı"


# ------------------------------------------------------------------ oturum belirteci
def default_token_file():
    base = os.environ.get("XDG_RUNTIME_DIR") or os.path.join(os.path.expanduser("~"), ".cache", "babelos")
    return os.path.join(base, "babeld.token")


def load_or_create_token(path):
    """Kullanıcıya özel belirteç (0600). Yeniden başlatmada aynı kalır; kabuk oturumu düşmez."""
    os.makedirs(os.path.dirname(path), mode=0o700, exist_ok=True)
    uid = getattr(os, "getuid", None)
    try:
        st = os.lstat(path)
        if stat.S_ISREG(st.st_mode) and (uid is None or (st.st_uid == uid() and not st.st_mode & 0o077)):
            with open(path, encoding="ascii", errors="replace") as f:
                token = f.read().strip()
            if re.fullmatch(r"[0-9a-f]{64}", token):
                return token
    except FileNotFoundError:
        pass
    token = secrets.token_hex(32)
    tmp = path + ".new"
    try:
        os.unlink(tmp)
    except FileNotFoundError:
        pass
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w", encoding="ascii") as f:
        f.write(token)
    os.replace(tmp, path)
    return token


def allowed_host_headers(bind_host, port):
    names = {"127.0.0.1", "localhost", "[::1]"}
    if bind_host not in ("", "0.0.0.0", "::"):
        names.add(bind_host.lower())
    return {n + ":" + str(port) for n in names}


# ------------------------------------------------------------------ mağaza proxy'si
def store_proxy_error(url):
    """https + whitelist değilse hata metni döndürür (yönlendirmeler dahil)."""
    target = urllib.parse.urlsplit(url)
    host = (target.hostname or "").lower()
    if target.scheme != "https":
        return "yalnızca https"
    if not any(host == h or host.endswith("." + h) for h in STORE_PROXY_HOSTS):
        return "whitelist dışı host: " + host
    return None


class AllowlistRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        error = store_proxy_error(newurl)
        if error:
            raise ValueError("yönlendirme reddedildi: " + error)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


STORE_OPENER = urllib.request.build_opener(AllowlistRedirect)


# ------------------------------------------------------------------ HTTP
def _diag_run(args, timeout=2):
    """Sabit argüman listesiyle kısa süreli salt-okunur komut; (rc, metin) döner."""
    try:
        r = subprocess.run(args, capture_output=True, text=True, timeout=timeout, check=False)
        return r.returncode, (r.stdout or "") + (r.stderr or "")
    except (FileNotFoundError, subprocess.TimeoutExpired, OSError):
        return -1, ""


def _proc_snapshot():
    """Bir /proc anlık görüntüsü: pid -> ppid/state/ticks/rss/uid/name."""
    rows = {}
    try:
        names = os.listdir("/proc")
    except OSError:
        return None
    for name in names:
        if not name.isdigit():
            continue
        pid = int(name)
        try:
            with open("/proc/" + name + "/stat", "rb") as handle:
                raw = handle.read().decode("utf-8", "replace")
            left = raw.find("(")
            right = raw.rfind(")")
            comm = raw[left + 1:right]
            rest = raw[right + 2:].split()
            ppid = int(rest[1])
            state = rest[0]
            ticks = int(rest[11]) + int(rest[12])
            rss_pages = int(rest[21])
            uid = None
            try:
                with open("/proc/" + name + "/status", encoding="utf-8", errors="replace") as handle:
                    for line in handle:
                        if line.startswith("Uid:"):
                            uid = int(line.split()[1])
                            break
            except (OSError, ValueError, IndexError):
                uid = None
        except (OSError, ValueError, IndexError):
            continue
        rows[pid] = {"ppid": ppid, "state": state, "ticks": ticks, "rss_pages": rss_pages, "uid": uid, "name": comm}
    return rows


def _proc_cpu_times():
    """Toplam CPU jiffies (toplam, boşta) — sistem CPU% hesabı için; okunamazsa None."""
    try:
        with open("/proc/stat", encoding="utf-8", errors="replace") as handle:
            for line in handle:
                if line.startswith("cpu "):
                    parts = [int(v) for v in line.split()[1:9]]
                    idle = parts[3] + (parts[4] if len(parts) > 4 else 0)
                    return sum(parts), idle
    except (OSError, ValueError):
        pass
    return None


def collect_processes(sample_seconds=0.2):
    """Salt-okunur süreç envanteri (Görev Yöneticisi kaynağı): iki /proc örneği arası CPU%."""
    cpu_first = _proc_cpu_times()
    first = _proc_snapshot()
    if first is None:
        return None, "/proc süreci envanteri alınamadı"
    time.sleep(sample_seconds)
    second = _proc_snapshot()
    if second is None:
        return None, "/proc süreci envanteri alınamadı"
    cpu_second = _proc_cpu_times()
    try:
        tck = os.sysconf("SC_CLK_TCK") or 100
    except (ValueError, OSError, AttributeError):
        tck = 100
    try:
        page_kb = max(1, os.sysconf("SC_PAGE_SIZE") // 1024)
    except (ValueError, OSError, AttributeError):
        page_kb = 4
    total_kb = None
    available_kb = None
    try:
        with open("/proc/meminfo", encoding="utf-8", errors="replace") as handle:
            for line in handle:
                if line.startswith("MemTotal:"):
                    total_kb = int(line.split()[1])
                elif line.startswith("MemAvailable:"):
                    available_kb = int(line.split()[1])
    except (OSError, ValueError, IndexError):
        total_kb = None
        available_kb = None
    try:
        import pwd
    except ImportError:
        pwd = None
    user_cache = {}

    def user_name(uid):
        if uid is None:
            return None
        if uid not in user_cache:
            label = str(uid)
            if pwd is not None:
                try:
                    label = pwd.getpwuid(uid).pw_name
                except KeyError:
                    label = str(uid)
            user_cache[uid] = label
        return user_cache[uid]

    processes = []
    for pid, row in second.items():
        before = first.get(pid)
        cpu = 0.0
        if before is not None and sample_seconds > 0:
            cpu = max(0.0, (row["ticks"] - before["ticks"]) / tck / sample_seconds * 100.0)
        rss_kb = max(0, row["rss_pages"]) * page_kb
        processes.append({
            "pid": pid,
            "ppid": row["ppid"],
            "name": row["name"],
            "state": row["state"],
            "cpuPercent": round(cpu, 1),
            "rssKb": rss_kb,
            "memPercent": round(rss_kb / total_kb * 100, 2) if total_kb else 0,
            "user": user_name(row["uid"]),
        })
    processes.sort(key=lambda item: (-item["cpuPercent"], -item["rssKb"], item["pid"]))
    # Sistem toplamları (Monitor performans grafiği): aynı örnek aralığında /proc/stat,
    # bellek toplamları /proc/meminfo'dan. Okunamazsa null — istemci uydurma yapmaz.
    cpu_percent = None
    if cpu_first and cpu_second:
        total_delta = cpu_second[0] - cpu_first[0]
        idle_delta = cpu_second[1] - cpu_first[1]
        if total_delta > 0:
            cpu_percent = round(max(0.0, min(100.0, (1.0 - idle_delta / total_delta) * 100.0)), 1)
    mem_used_kb = max(0, total_kb - available_kb) if (total_kb and available_kb is not None) else None
    system = {
        "cpuPercent": cpu_percent,
        "memTotalKb": total_kb or 0,
        "memUsedKb": mem_used_kb or 0,
        "memPercent": round(mem_used_kb / total_kb * 100, 1) if (total_kb and mem_used_kb is not None) else None,
    }
    return {"source": "host", "sampleSeconds": sample_seconds, "total": len(processes), "processes": processes[:250], "system": system}, None


def _ancestor_pids():
    chain = set()
    current = os.getpid()
    while current and current > 0 and current not in chain:
        chain.add(current)
        try:
            with open("/proc/" + str(current) + "/stat", "rb") as handle:
                raw = handle.read().decode("utf-8", "replace")
            rest = raw[raw.rfind(")") + 2:].split()
            parent = int(rest[1])
        except (OSError, ValueError, IndexError):
            break
        if parent <= 0 or parent == current:
            break
        current = parent
    return chain


def kill_process(pid):
    """Onaylı SIGTERM: babeld'in kendisi ve üst süreçleri (init/oturum) asla hedef alınamaz."""
    if isinstance(pid, bool) or not isinstance(pid, int) or pid < 2:
        return None, "geçersiz pid"
    if pid == os.getpid():
        return None, "babeld kendi sürecini sonlandıramaz"
    if pid in _ancestor_pids():
        return None, "babeld'in üst süreçleri korunur (init/oturum)"
    try:
        with open("/proc/" + str(pid) + "/stat", "rb") as handle:
            raw = handle.read().decode("utf-8", "replace")
    except OSError:
        return None, "süreç bulunamadı"
    rest = raw[raw.rfind(")") + 2:].split()
    if rest and rest[0] == "Z":
        return None, "süreç zaten sonlanmış (zombi)"
    try:
        os.kill(pid, signal.SIGTERM)
    except ProcessLookupError:
        return None, "süreç bulunamadı"
    except PermissionError:
        return None, "bu sürece sinyal göndermek için yetki yok"
    except OSError as exc:
        return None, ("sinyal gönderilemedi: " + str(exc))[:200]
    return {"state": "terminating", "pid": pid, "signal": "SIGTERM"}, None


def _startup_dir():
    cfg = os.environ.get("XDG_CONFIG_HOME") or os.path.join(os.path.expanduser("~"), ".config")
    return os.path.join(cfg, "autostart")


def _parse_desktop_entry(path):
    """*.desktop dosyasından [Desktop Entry] Name/Exec/Icon alanlarını okur (salt-okunur)."""
    name = ""
    exec_cmd = ""
    icon = ""
    try:
        with open(path, encoding="utf-8", errors="replace") as handle:
            in_entry = False
            for line in handle:
                line = line.strip()
                if line.startswith("["):
                    in_entry = line == "[Desktop Entry]"
                    continue
                if not in_entry or "=" not in line:
                    continue
                key, value = line.split("=", 1)
                key = key.strip()
                value = value.strip()
                if key == "Name" and not name:
                    name = value
                elif key == "Exec" and not exec_cmd:
                    exec_cmd = value
                elif key == "Icon" and not icon:
                    icon = value
    except OSError:
        pass
    return name, exec_cmd, icon


def collect_startup():
    """Kullanıcı başlangıç kayıtları: *.desktop etkin, *.desktop.disabled devre dışı."""
    directory = _startup_dir()
    entries = []
    try:
        names = sorted(os.listdir(directory))
    except OSError:
        names = []
    for filename in names:
        disabled = filename.endswith(".desktop.disabled")
        if not disabled and not filename.endswith(".desktop"):
            continue
        full = os.path.join(directory, filename)
        if not os.path.isfile(full) or os.path.islink(full):
            continue
        name, exec_cmd, icon = _parse_desktop_entry(full)
        stem = filename[:-len(".desktop.disabled")] if disabled else filename[:-len(".desktop")]
        entries.append({
            "id": filename,
            "name": (name or stem)[:120],
            "exec": exec_cmd[:200],
            "icon": icon[:80],
            "enabled": not disabled,
        })
    return {"source": "host", "dir": directory, "entries": entries[:100]}, None


STARTUP_ID_RE = re.compile(r"^[A-Za-z0-9._-]+\\.desktop(\\.disabled)?$")


def set_startup_enabled(entry_id, enabled):
    """Kaydı .desktop <-> .desktop.disabled arasında yeniden adlandırır (geri alınabilir)."""
    if (not isinstance(entry_id, str) or not STARTUP_ID_RE.match(entry_id)
            or ".." in entry_id or "/" in entry_id or "\\\\" in entry_id):
        return None, "geçersiz başlangıç kaydı"
    directory = os.path.realpath(_startup_dir())
    base = entry_id[:-len(".disabled")] if entry_id.endswith(".disabled") else entry_id
    target_name = base if enabled else base + ".disabled"
    source_path = os.path.join(directory, entry_id)
    target_path = os.path.join(directory, target_name)
    if os.path.realpath(os.path.dirname(source_path)) != directory:
        return None, "geçersiz başlangıç kaydı"
    if not os.path.isfile(source_path) or os.path.islink(source_path):
        return None, "başlangıç kaydı bulunamadı"
    if entry_id == target_name:
        return {"id": target_name, "enabled": enabled}, None
    if os.path.lexists(target_path):
        return None, "hedef kayıt zaten var"
    try:
        os.rename(source_path, target_path)
    except OSError as exc:
        return None, ("yeniden adlandırılamadı: " + str(exc))[:200]
    return {"id": target_name, "enabled": enabled}, None


def collect_events(limit=250):
    """Salt-okunur systemd journal olayları (Olay Görüntüleyicisi kaynağı).

    Sabit journalctl argümanları; istemci girdisi komuta girmez. journalctl
    yoksa/zaman aşarsa available=False — uydurma kayıt üretilmez.
    """
    rc, out = _diag_run(["journalctl", "--no-pager", "--output=json", "--lines=" + str(limit)], timeout=5)
    if rc == -1:
        return {"available": False, "events": [], "error": "journalctl kullanılamıyor", "total": 0}
    if rc != 0:
        first = next((ln.strip() for ln in out.splitlines() if ln.strip()), "journal okunamadı")
        return {"available": False, "events": [], "error": first[:200], "total": 0}
    events = []
    for line in out.splitlines():
        line = line.strip()
        if not line.startswith("{"):
            continue
        try:
            row = json.loads(line)
        except Exception:
            continue
        if not isinstance(row, dict):
            continue
        try:
            priority = int(row.get("PRIORITY", 6))
        except (TypeError, ValueError):
            priority = 6
        level = "err" if priority <= 3 else "warn" if priority == 4 else "debug" if priority == 7 else "info"
        try:
            ts = int(row.get("__REALTIME_TIMESTAMP", 0)) // 1000
        except (TypeError, ValueError):
            ts = 0
        message = row.get("MESSAGE", "")
        if not isinstance(message, str):
            message = str(message)
        unit = row.get("_SYSTEMD_UNIT") or row.get("SYSLOG_IDENTIFIER") or row.get("_COMM") or ""
        if not isinstance(unit, str):
            unit = str(unit)
        events.append({"ts": ts, "level": level, "unit": unit[:120], "message": message[:500]})
    events.reverse()
    return {"available": True, "events": events[:limit], "error": None, "total": len(events)}


BT_MAC_RE = re.compile(r"^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$")


def collect_bluetooth():
    """Salt-okunur ana bilgisayar Bluetooth durumu (Denetim Masası BT sekmesi).

    Yalnız sabit bluetoothctl alt komutları çalışır; bluetoothctl yoksa
    available=False — uydurma aygıt üretilmez.
    """
    rc, out = _diag_run(["bluetoothctl", "show"], timeout=3)
    if rc == -1:
        return {"available": False, "controller": None, "devices": [], "error": "bluetoothctl kullanılamıyor"}
    if rc != 0:
        first = next((ln.strip() for ln in out.splitlines() if ln.strip()), "Bluetooth denetleyicisi okunamadı")
        return {"available": False, "controller": None, "devices": [], "error": first[:200]}
    controller = {"address": "", "name": "", "powered": False, "discoverable": False, "pairable": False}
    for ln in out.splitlines():
        s = ln.strip()
        if s.startswith("Controller "):
            rest = s[len("Controller "):]
            controller["address"] = (rest.split("(")[0].strip() if "(" in rest else rest.strip())[:32]
        elif s.startswith("Name:"):
            controller["name"] = s[5:].strip()[:80]
        elif s.startswith("Powered:"):
            controller["powered"] = s[8:].strip().lower() == "yes"
        elif s.startswith("Discoverable:"):
            controller["discoverable"] = s[len("Discoverable:"):].strip().lower() == "yes"
        elif s.startswith("Pairable:"):
            controller["pairable"] = s[len("Pairable:"):].strip().lower() == "yes"
    devices = []
    rc2, out2 = _diag_run(["bluetoothctl", "devices"], timeout=3)
    if rc2 == 0:
        for ln in out2.splitlines()[:12]:
            s = ln.strip()
            if s.startswith("Device "):
                s = s[len("Device "):]
            parts = s.split(None, 1)
            if not parts or not BT_MAC_RE.match(parts[0]):
                continue
            addr = parts[0].upper()
            info = {"address": addr, "name": (parts[1].strip()[:80] if len(parts) > 1 else ""), "paired": False, "connected": False, "icon": ""}
            rc3, out3 = _diag_run(["bluetoothctl", "info", addr], timeout=3)
            if rc3 == 0:
                for il in out3.splitlines():
                    t = il.strip()
                    if t.startswith("Name:"):
                        info["name"] = t[5:].strip()[:80] or info["name"]
                    elif t.startswith("Paired:"):
                        info["paired"] = t[7:].strip().lower() == "yes"
                    elif t.startswith("Connected:"):
                        info["connected"] = t[10:].strip().lower() == "yes"
                    elif t.startswith("Icon:"):
                        info["icon"] = t[5:].strip()[:40]
            devices.append(info)
    return {"available": True, "controller": controller, "devices": devices, "error": None}


def _pactl_names(kind):
    rc, out = _diag_run(["pactl", "list", "short", kind], timeout=3)
    names = []
    if rc == 0:
        for ln in out.splitlines()[:20]:
            cols = ln.split()
            if len(cols) >= 2:
                names.append(cols[1][:160])
    return names


def _volume_pct(text):
    i = (text or "").find("%")
    if i < 0:
        return None
    j = i - 1
    while j >= 0 and text[j].isdigit():
        j -= 1
    digs = text[j + 1:i]
    return int(digs) if digs else None


def _pactl_volume(kind, name):
    rc, out = _diag_run(["pactl", "get-" + kind + "-volume", name], timeout=3)
    return _volume_pct(out) if rc == 0 else None


def _pactl_muted(kind, name):
    rc, out = _diag_run(["pactl", "get-" + kind + "-mute", name], timeout=3)
    t = (out or "").strip().lower() if rc == 0 else ""
    if t.endswith("yes"):
        return True
    if t.endswith("no"):
        return False
    return None


def collect_audio():
    """Salt-okunur ana bilgisayar ses durumu (Denetim Masası Ses sekmesi).

    pactl yoksa available=False — uydurma aygıt/ses düzeyi üretilmez.
    """
    rc, out = _diag_run(["pactl", "info"], timeout=3)
    if rc == -1:
        return {"available": False, "defaultSink": "", "defaultSource": "", "sinks": [], "sources": [], "error": "pactl kullanılamıyor"}
    if rc != 0:
        first = next((ln.strip() for ln in out.splitlines() if ln.strip()), "ses bilgisi okunamadı")
        return {"available": False, "defaultSink": "", "defaultSource": "", "sinks": [], "sources": [], "error": first[:200]}
    default_sink = ""
    default_source = ""
    for ln in out.splitlines():
        s = ln.strip()
        if s.startswith("Default Sink:"):
            default_sink = s[len("Default Sink:"):].strip()[:160]
        elif s.startswith("Default Source:"):
            default_source = s[len("Default Source:"):].strip()[:160]

    def endpoints(kind):
        rows = []
        for name in _pactl_names(kind + "s")[:8]:
            rows.append({"name": name, "volume": _pactl_volume(kind, name), "muted": _pactl_muted(kind, name)})
        return rows

    return {"available": True, "defaultSink": default_sink, "defaultSource": default_source,
            "sinks": endpoints("sink"), "sources": endpoints("source"), "error": None}


def _action_error(rc, out, fallback):
    if rc == -1:
        return "komut kullanılamıyor"
    first = next((ln.strip() for ln in out.splitlines() if ln.strip()), fallback)
    return first[:200]


def bluetooth_power(on):
    rc, out = _diag_run(["bluetoothctl", "power", "on" if on else "off"], timeout=5)
    if rc != 0:
        return None, _action_error(rc, out, "Bluetooth gücü değiştirilemedi")
    return {"ok": True, "power": bool(on)}, None


def bluetooth_connect(address, connect):
    if not isinstance(address, str) or not BT_MAC_RE.match(address):
        return None, "geçersiz Bluetooth adresi"
    addr = address.upper()
    known = collect_bluetooth()
    if not known["available"]:
        return None, known["error"] or "Bluetooth kullanılamıyor"
    if not any(d["address"] == addr for d in known["devices"]):
        return None, "bilinmeyen aygıt"
    rc, out = _diag_run(["bluetoothctl", "connect" if connect else "disconnect", addr], timeout=10)
    if rc != 0:
        return None, _action_error(rc, out, "bağlantı kurulamadı")
    return {"ok": True, "address": addr, "connected": bool(connect)}, None


def _audio_member(kind, name):
    return isinstance(name, str) and name in _pactl_names(kind + "s")


def audio_volume(kind, name, volume):
    if kind not in ("sink", "source") or not _audio_member(kind, name):
        return None, "bilinmeyen ses aygıtı"
    rc, out = _diag_run(["pactl", "set-" + kind + "-volume", name, str(volume) + "%"], timeout=3)
    if rc != 0:
        return None, _action_error(rc, out, "ses düzeyi ayarlanamadı")
    return {"ok": True, "kind": kind, "name": name, "volume": volume}, None


def audio_mute(kind, name, muted):
    if kind not in ("sink", "source") or not _audio_member(kind, name):
        return None, "bilinmeyen ses aygıtı"
    rc, out = _diag_run(["pactl", "set-" + kind + "-mute", name, "1" if muted else "0"], timeout=3)
    if rc != 0:
        return None, _action_error(rc, out, "sessiz durumu ayarlanamadı")
    return {"ok": True, "kind": kind, "name": name, "muted": bool(muted)}, None


def audio_default(kind, name):
    if kind not in ("sink", "source") or not _audio_member(kind, name):
        return None, "bilinmeyen ses aygıtı"
    rc, out = _diag_run(["pactl", "set-default-" + kind, name], timeout=3)
    if rc != 0:
        return None, _action_error(rc, out, "varsayılan aygıt ayarlanamadı")
    return {"ok": True, "kind": kind, "name": name}, None


UPDATE_STATE_PATHS = ["/var/lib/babelos/update-check.json"]


def _update_state_paths():
    paths = list(UPDATE_STATE_PATHS)
    home = os.path.expanduser("~")
    if home and home != "~":
        paths.append(os.path.join(home, ".local", "state", "babelos", "update-check.json"))
    return paths


def collect_update():
    """Zamanlanmış güncelleme denetimi durumu (salt-okunur özet).

    Durum dosyası babelos-update check tarafından yazılır (timer ya da
    elle denetim); burada yalnız okunur — ağ denetimi yapılmaz. En yeni
    durum dosyası kazanır (sistem /var/lib öncelikli değil, zaman öncelikli).
    """
    present = shutil.which("babelos-update") is not None
    rc, _out = _diag_run(["systemctl", "is-enabled", "--quiet", "babelos-update.timer"], timeout=3)
    checked_at = None
    upgradable = None
    best_ts = -1
    for path in _update_state_paths():
        try:
            with open(path, encoding="utf-8") as fh:
                data = json.load(fh)
        except Exception:
            continue
        if not isinstance(data, dict):
            continue
        ts = data.get("checkedAt")
        if isinstance(ts, bool) or not isinstance(ts, int) or ts <= 0:
            continue
        if ts > best_ts:
            best_ts = ts
            checked_at = ts
            up = data.get("upgradable")
            upgradable = up if isinstance(up, int) and not isinstance(up, bool) and up >= 0 else None
    enabled = rc == 0
    return {"available": present, "checkedAt": checked_at, "upgradable": upgradable,
            "timerEnabled": enabled, "frequency": _update_frequency_from_timer(enabled),
            "error": None if present else "babelos-update bulunamadı"}


def run_update_check():
    rc, out = _diag_run(["babelos-update", "check"], timeout=30)
    if rc != 0:
        return None, _action_error(rc, out, "güncelleme denetimi başarısız")
    report = collect_update()
    report["ok"] = True
    return report, None


UPDATE_TIMER_PATH = "/etc/systemd/system/babelos-update.timer"


def _update_timer_template(interval):
    return (
        "[Unit]\\n"
        "Description=BabelOS scheduled package update check\\n"
        "\\n"
        "[Timer]\\n"
        "OnBootSec=15min\\n"
        "OnUnitActiveSec=" + interval + "\\n"
        "RandomizedDelaySec=2h\\n"
        "Persistent=true\\n"
        "\\n"
        "[Install]\\n"
        "WantedBy=timers.target\\n"
    )


def _update_frequency_from_timer(enabled):
    if not enabled:
        return "off"
    try:
        with open(UPDATE_TIMER_PATH, encoding="utf-8") as fh:
            text = fh.read()
    except Exception:
        return "unknown"
    match = re.search(r"^OnUnitActiveSec=(\\S+)", text, re.M)
    if not match:
        return "unknown"
    value = match.group(1)
    if value in ("6h",):
        return "6h"
    if value in ("24h", "1d"):
        return "daily"
    if value in ("7d", "1week"):
        return "weekly"
    return "unknown"


def set_update_frequency(frequency):
    """Denetim sıklığını sabit şablonlarla ayarlar; hata olursa önceki
    birim geri yüklenir. Yalnız 6h/daily/weekly/off kabul edilir."""
    if frequency == "off":
        rc, out = _diag_run(["systemctl", "disable", "--now", "babelos-update.timer"], timeout=15)
        if rc != 0:
            return None, _action_error(rc, out, "zamanlayıcı kapatılamadı")
        report = collect_update()
        report["ok"] = True
        return report, None
    if frequency not in ("6h", "daily", "weekly"):
        return None, "geçersiz sıklık"
    content = _update_timer_template({"6h": "6h", "daily": "24h", "weekly": "7d"}[frequency])
    previous = None
    try:
        with open(UPDATE_TIMER_PATH, encoding="utf-8") as fh:
            previous = fh.read()
    except Exception:
        previous = None

    def restore():
        try:
            if previous is None:
                os.unlink(UPDATE_TIMER_PATH)
            else:
                with open(UPDATE_TIMER_PATH, "w", encoding="utf-8") as fh:
                    fh.write(previous)
        except Exception:
            pass
        _diag_run(["systemctl", "daemon-reload"], timeout=15)

    try:
        tmp = UPDATE_TIMER_PATH + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            fh.write(content)
        os.replace(tmp, UPDATE_TIMER_PATH)
    except Exception as error:
        return None, "zamanlayıcı yazılamadı: " + str(error)
    rc, out = _diag_run(["systemctl", "daemon-reload"], timeout=15)
    if rc != 0:
        restore()
        return None, _action_error(rc, out, "systemd yeniden yüklenemedi")
    rc, out = _diag_run(["systemctl", "enable", "--now", "babelos-update.timer"], timeout=15)
    if rc != 0:
        restore()
        return None, _action_error(rc, out, "zamanlayıcı etkinleştirilemedi")
    report = collect_update()
    report["ok"] = True
    return report, None


def collect_hardware():
    """Salt-okunur donanım envanteri (Aygıt Yöneticisi kaynağı).

    Yalnız sabit komut adları çalışır; aygıt durumu asla değiştirilmez.
    lspci/lsusb yoksa bölüm available=False döner, uydurma yapılmaz.
    """
    sections = {}

    def _lines(args, timeout=3):
        rc, out = _diag_run(args, timeout=timeout)
        return rc, [ln for ln in out.splitlines() if ln.strip()] if rc == 0 else []

    items = []
    rc, lines = _lines(["lspci", "-nn"])
    for ln in lines[:100]:
        m = re.match(r"^(\\S+)\\s+(.+?):\\s+(.*)$", ln)
        if m:
            items.append({"address": m.group(1), "class": m.group(2).strip(), "name": m.group(3).strip()[:160]})
        else:
            items.append({"address": "", "class": "", "name": ln.strip()[:160]})
    sections["pci"] = {"available": rc == 0, "source": "lspci -nn", "items": items}

    items = []
    rc, lines = _lines(["lsusb"])
    for ln in lines[:50]:
        m = re.match(r"^Bus\\s+(\\d+)\\s+Device\\s+(\\d+):\\s+ID\\s+([0-9a-fA-F:]+)\\s+(.*)$", ln)
        if m:
            items.append({"bus": m.group(1), "device": m.group(2), "id": m.group(3), "name": m.group(4).strip()[:160]})
        else:
            items.append({"bus": "", "device": "", "id": "", "name": ln.strip()[:160]})
    sections["usb"] = {"available": rc == 0, "source": "lsusb", "items": items}

    bitems = []
    try:
        result, error = list_block_devices()
        if not error and result:
            for dev in result.get("devices") or []:
                bitems.append({"path": dev.get("path", ""), "type": dev.get("type", ""),
                               "size": dev.get("size"), "model": dev.get("model", ""),
                               "mountpoints": dev.get("mountpoints") or []})
        sections["block"] = {"available": not error, "source": "lsblk", "items": bitems}
    except Exception:
        sections["block"] = {"available": False, "source": "lsblk", "items": []}

    items = []
    rc, lines = _lines(["ip", "-brief", "link"])
    for ln in lines[:20]:
        parts = ln.split()
        if len(parts) >= 2:
            mac = parts[2] if len(parts) > 2 and ":" in parts[2] else ""
            items.append({"name": parts[0], "state": parts[1], "mac": mac})
    sections["network"] = {"available": rc == 0, "source": "ip -brief link", "items": items}

    aitems = []
    for kind, args in (("sink", ["pactl", "list", "short", "sinks"]), ("source", ["pactl", "list", "short", "sources"])):
        rc, lines = _lines(args)
        for ln in lines[:20]:
            cols = ln.split("\t") if "\t" in ln else ln.split()
            if len(cols) >= 2:
                aitems.append({"kind": kind, "name": cols[1][:120]})
    if not aitems:
        try:
            with open("/proc/asound/cards", encoding="utf-8", errors="replace") as fh:
                for ln in fh:
                    ln = ln.strip()
                    if ln and ln[0].isdigit():
                        aitems.append({"kind": "card", "name": ln[:160]})
        except OSError:
            pass
    sections["audio"] = {"available": bool(aitems), "source": "pactl//proc/asound/cards", "items": aitems}

    bitems = []
    rc, lines = _lines(["bluetoothctl", "show"])
    for ln in lines[:40]:
        s = ln.strip()
        if s.startswith("Controller "):
            rest = s[len("Controller "):]
            addr = rest.split("(")[0].strip() if "(" in rest else rest.strip()
            bitems.append({"name": "", "address": addr, "powered": ""})
        elif s.startswith("Name:") and bitems:
            bitems[-1]["name"] = s[5:].strip() or bitems[-1]["name"]
        elif s.startswith("Powered:") and bitems:
            bitems[-1]["powered"] = s[8:].strip()
    sections["bluetooth"] = {"available": rc == 0, "source": "bluetoothctl show", "items": bitems}

    iitems = []
    try:
        with open("/proc/bus/input/devices", encoding="utf-8", errors="replace") as fh:
            for ln in fh:
                if ln.startswith("N: Name="):
                    iitems.append({"name": ln.strip()[8:].strip('"')[:120]})
                if len(iitems) >= 25:
                    break
    except OSError:
        pass
    sections["input"] = {"available": bool(iitems), "source": "/proc/bus/input/devices", "items": iitems}

    summary = ["%s: %d aygıt" % (k, len(v["items"])) for k, v in sections.items()]
    return {"runtime": "babeld-hardware",
            "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "sections": sections, "summary": summary}


def collect_diagnostics():
    """Salt-okunur sistem anlık görüntüsü (AI sorun giderme bağlamı).

    Yalnız sabit komut adları ve argümanlar çalışır; shell yok, girdi yok.
    Gizli bilgi (anahtar, belirteç) asla döndürülmez.
    """
    uname = os.uname() if hasattr(os, "uname") else None
    uptime = None
    try:
        with open("/proc/uptime", encoding="utf-8") as fh:
            uptime = round(float(fh.read().split()[0]))
    except (OSError, ValueError, IndexError):
        pass
    load = None
    try:
        load = [round(float(x), 2) for x in os.getloadavg()]
    except (AttributeError, OSError):
        load = None
    memory = {"totalBytes": None, "availableBytes": None}
    try:
        with open("/proc/meminfo", encoding="utf-8") as fh:
            for line in fh:
                parts = line.split()
                if len(parts) >= 2:
                    if parts[0] == "MemTotal:":
                        memory["totalBytes"] = int(parts[1]) * 1024
                    elif parts[0] == "MemAvailable:":
                        memory["availableBytes"] = int(parts[1]) * 1024
    except (OSError, ValueError):
        pass
    disks = {}
    for label, path in (("root", "/"), ("home", ROOT)):
        try:
            du = shutil.disk_usage(path)
            disks[label] = {"path": path, "totalBytes": du.total, "usedBytes": du.used,
                            "freeBytes": du.free,
                            "usedPercent": round(du.used * 100 / du.total, 1) if du.total else None}
        except OSError:
            continue
    units = ["NetworkManager", "nftables", "sshd", "smb", "ollama", "bluetooth",
             "systemd-timesyncd", "babel-guard-update.timer"]
    services = {}

    def _unit_state(args):
        rc, out = _diag_run(args)
        first = out.strip().splitlines()[0] if out.strip() else ""
        if rc == 0 and first == "active":
            return "active"
        if first in ("inactive", "failed", "activating", "deactivating"):
            return first
        return "unknown"

    for unit in units:
        services[unit] = _unit_state(["systemctl", "is-active", unit])
    services["babeld (kullanıcı)"] = _unit_state(["systemctl", "--user", "is-active", "babeld"])
    failed = []
    rc, out = _diag_run(["systemctl", "--failed", "--no-legend", "--plain"], timeout=3)
    if rc == 0:
        for line in out.splitlines():
            line = line.strip()
            if line:
                failed.append(line[:200])
            if len(failed) >= 20:
                break
    journal = []
    rc, out = _diag_run(["journalctl", "-p", "err", "-n", "25", "--no-pager", "-o", "short-iso"], timeout=3)
    if rc == 0:
        journal = [ln[:240] for ln in out.splitlines() if ln.strip()][-25:]
    rc, net = _diag_run(["ip", "-brief", "address"], timeout=2)
    network = [ln.strip()[:160] for ln in net.splitlines() if ln.strip()][:12] if rc == 0 else []
    ollama_models = []
    ollama_alive = False
    try:
        tags = http_json(OLLAMA_HOST + "/api/tags", timeout=2)
        ollama_alive = True
        ollama_models = [m.get("name", "") for m in tags.get("models", []) if m.get("name")][:20]
    except Exception:
        pass
    summary = []
    if failed:
        summary.append("Başarısız systemd birimleri (%d): %s" % (len(failed), ", ".join(f.split()[0] for f in failed[:8])))
    else:
        summary.append("Başarısız systemd birimi yok ya da sorgulanamadı.")
    for unit in ("NetworkManager", "ollama", "babeld (kullanıcı)"):
        state = services.get(unit, "unknown")
        if state != "active":
            summary.append("Kritik servis etkin değil: %s = %s" % (unit, state))
    root_disk = disks.get("root")
    if root_disk and root_disk["usedPercent"] is not None:
        summary.append("Disk (/): %s dolu (boş %d bayt)." % (root_disk["usedPercent"], root_disk["freeBytes"]))
        if root_disk["usedPercent"] >= 90:
            summary.append("UYARI: Disk doluluk kritik seviyede; alan açmak gerekebilir.")
    if memory["totalBytes"]:
        summary.append("Bellek: toplam %d bayt, uygun %s bayt." % (memory["totalBytes"], memory["availableBytes"]))
    summary.append("Ollama: %s%s" % ("çalışıyor" if ollama_alive else "yanıt vermiyor", ("; modeller: " + ", ".join(ollama_models)) if ollama_models else ""))
    if journal:
        summary.append("Son hata günlüğü: %d kayıt (journalctl -p err)." % len(journal))
    return {
        "runtime": "babeld", "version": VERSION,
        "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "system": {
            "os": ((uname.sysname + " " + uname.release).strip() if uname else "unknown"),
            "machine": (uname.machine if uname else "unknown"),
            "uptimeSeconds": uptime, "loadAvg": load, "memory": memory,
        },
        "disk": disks, "services": services, "failedUnits": failed,
        "journalErrors": journal, "network": network,
        "ollama": {"alive": ollama_alive, "models": ollama_models, "host": OLLAMA_HOST},
        "providers": {"order": PROVIDER_ORDER, "model": MODEL,
                      "openaiBase": OPENAI_BASE, "openaiConfigured": bool(OPENAI_BASE and OPENAI_KEY)},
        "logTail": LOG[-20:], "summary": summary,
    }


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "babeld/" + VERSION
    timeout = 30  # yarım gönderilen istekler iş parçacığını sonsuza dek tutmasın

    def end_headers(self):
        # Yalnız yerel file:// kabuğu (Origin "null") yanıtı okuyabilir; "*" asla.
        headers = getattr(self, "headers", None)
        if headers is not None and headers.get("Origin") == "null":
            self.send_header("Access-Control-Allow-Origin", "null")
            self.send_header("Vary", "Origin")
        super().end_headers()

    def _send(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        if self.close_connection:
            self.send_header("Connection", "close")
        self.end_headers()
        self.wfile.write(body)

    def _reject(self, code, error, drain=None):
        # Reddedilen isteğin gövdesi okunmazsa keep-alive akışında sonraki istek
        # sanılır; istemci de yazarken bağlantı koparsa yanıtı göremez (EPIPE).
        try:
            n = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            n = -1
        left = n if 0 < n <= (drain or MAX_CHAT_BYTES) else 0
        while left:
            chunk = self.rfile.read(min(left, 65536))
            if not chunk:
                break
            left -= len(chunk)
        self.close_connection = True
        self._send(code, {"error": error})

    def _admit(self):
        """Host/Origin kapısı: DNS rebinding ve web sayfaları reddedilir."""
        host = (self.headers.get("Host") or "").strip().lower()
        if host not in getattr(self.server, "allowed_hosts", ()):
            self._reject(421, "geçersiz Host başlığı")
            return False
        origin = self.headers.get("Origin")
        if origin is not None and origin != "null":
            self._reject(403, "web sayfalarından erişim kapalı")
            return False
        return True

    def _token_ok(self, allow_query=False):
        supplied = self.headers.get("X-Babel-Token") or ""
        auth = self.headers.get("Authorization") or ""
        if not supplied and auth.startswith("Bearer "):
            supplied = auth[7:]
        if not supplied and allow_query:
            # Tarayıcı WebSocket API'si özel başlık gönderemez; yalnız akış ucunda.
            supplied = (urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query).get("token") or [""])[0]
        return bool(TOKEN) and hmac.compare_digest(supplied.encode("utf-8", "replace"), TOKEN.encode())

    def do_OPTIONS(self):
        if not self._admit():
            return
        self.send_response(204)
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Babel-Token, Authorization")
        self.send_header("Access-Control-Allow-Methods", "GET,POST,OPTIONS")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Access-Control-Max-Age", "600")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        if not self._admit():
            return
        path = self.path.split("?")[0]
        websocket = path == "/v1/stream" and (self.headers.get("Upgrade") or "").lower() == "websocket"
        if path != "/health" and not self._token_ok(allow_query=websocket):
            self._reject(401, "yetkisiz: babeld oturum belirteci gerekli")
            return
        if websocket:
            if ws_handshake(self):
                self.connection.settimeout(None)  # boşta duran akış kapanmasın
                self.close_connection = True
                try:
                    ws_serve(self)
                except Exception as e:
                    log("ws hata: " + str(e))
            return
        if path in ("/api/runtime/storage/devices", "/babelapi/runtime/storage/devices"):
            if self.headers.get("Origin") != "null":
                self._send(403, {"error": "yalnız yerel BabelOS oturumu"})
                return
            result, error = list_block_devices()
            if error:
                self._send(503, {"error": error, "source": "unavailable", "devices": []})
            else:
                self._send(200, result)
        elif path == "/health":
            if not self._token_ok():
                self._send(200, {"ok": True, "version": VERSION})
                return
            ok = False
            try:
                http_json(OLLAMA_HOST + "/api/tags", timeout=2)
                ok = True
            except Exception:
                pass
            self._send(200, {"ok": True, "version": VERSION, "ollama": ok,
                             "providers": PROVIDER_ORDER, "root": ROOT, "log": LOG[-20:]})
        elif path.startswith("/api/runtime/wine/tasks/") or path.startswith("/babelapi/runtime/wine/tasks/"):
            task_id = path.rsplit("/", 1)[-1]
            if not re.fullmatch(r"[0-9a-f]{32}", task_id):
                self._send(400, {"error": "geçersiz görev kimliği"})
                return
            with WINE_TASK_LOCK:
                task = WINE_TASKS.get(task_id)
                result = dict(task) if task else None
                if result:
                    result["log"] = list(result["log"])
            self._send(200 if result else 404, result or {"error": "görev bulunamadı"})
        elif path in ("/api/runtime/clamav/quarantine", "/babelapi/runtime/clamav/quarantine"):
            self._send(200, {"items": list_quarantined()})
        elif path in ("/api/runtime/clamav", "/babelapi/runtime/clamav"):
            # Read-only ClamAV health: fixed executable names, bounded subprocesses.
            engine = shutil.which("clamscan")
            version = ""
            if engine:
                try:
                    probe = subprocess.run([engine, "--version"], capture_output=True, text=True, timeout=3, check=False)
                    version = probe.stdout.strip()[:160] if probe.returncode == 0 else ""
                except (subprocess.TimeoutExpired, OSError):
                    pass
            dbfiles = []
            try:
                dbfiles = [os.path.join(CLAM_DB_DIR, n) for n in os.listdir(CLAM_DB_DIR)
                           if n.endswith((".cvd", ".cld")) and os.path.isfile(os.path.join(CLAM_DB_DIR, n))]
            except OSError:
                pass
            newest = max((os.path.getmtime(p) for p in dbfiles), default=0)
            age = max(0, int(time.time() - newest)) if newest else None
            try:
                timer = subprocess.run(["systemctl", "is-enabled", "--quiet", "babel-guard-update.timer"],
                                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=3, check=False).returncode == 0
            except (FileNotFoundError, subprocess.TimeoutExpired):
                timer = False
            fresh = age is not None and age <= 7 * 86400
            self._send(200, {"runtime": "clamav", "installed": bool(engine), "version": version,
                             "database": bool(dbfiles), "databaseAgeSeconds": age, "fresh": fresh,
                             "timerEnabled": timer, "ready": bool(engine and fresh and timer)})
        elif path in ("/api/runtime/wine", "/babelapi/runtime/wine"):
            # Salt-okunur yerel yetenek kontrolü. İstek hiçbir komut çalıştırmaz;
            # subprocess argüman listesi kullanılır, shell yok.
            packages = ("wine", "wine-mono", "winetricks")
            installed = {}
            for package in packages:
                try:
                    result = subprocess.run(["pacman", "-Q", package],
                                            capture_output=True, text=True,
                                            timeout=3, check=False)
                    installed[package] = result.returncode == 0
                except (FileNotFoundError, subprocess.TimeoutExpired):
                    installed[package] = False
            installer = (shutil.which("pkexec") is not None and
                         os.access("/usr/local/libexec/babelos-wine-install", os.X_OK))
            self._send(200, {"runtime": "wine", "available": shutil.which("pacman") is not None and installer,
                             "installed": installed,
                             "ready": all(installed.values())})
        elif path in ("/v1/diagnostics", "/api/diagnostics", "/babelapi/diagnostics"):
            # Salt-okunur sistem tanılaması: sabit komutlar, sır yok.
            # Belirteç kapısı yukarıda zaten uygulandı (/health dışında).
            self._send(200, collect_diagnostics())
        elif path in ("/api/runtime/hardware", "/babelapi/runtime/hardware"):
            # Salt-okunur donanım envanteri (Aygıt Yöneticisi); belirteç kapılı.
            self._send(200, collect_hardware())
        elif path in ("/api/runtime/processes", "/babelapi/runtime/processes"):
            # Salt-okunur ana bilgisayar süreç envanteri (Görev Yöneticisi); belirteç kapılı.
            result, error = collect_processes()
            if error:
                self._send(503, {"error": error})
            else:
                self._send(200, result)
        elif path in ("/api/runtime/events", "/babelapi/runtime/events"):
            # Salt-okunur systemd journal olayları (Olay Görüntüleyicisi); belirteç kapılı.
            self._send(200, collect_events())
        elif path in ("/api/runtime/bluetooth", "/babelapi/runtime/bluetooth"):
            # Salt-okunur ana bilgisayar Bluetooth durumu (Denetim Masası BT sekmesi); belirteç kapılı.
            self._send(200, collect_bluetooth())
        elif path in ("/api/runtime/audio", "/babelapi/runtime/audio"):
            # Salt-okunur ana bilgisayar ses durumu (Denetim Masası Ses sekmesi); belirteç kapılı.
            self._send(200, collect_audio())
        elif path in ("/api/runtime/update", "/babelapi/runtime/update"):
            # Zamanlanmış güncelleme denetimi durumu (timer + durum dosyası); belirteç kapılı.
            self._send(200, collect_update())
        elif path in ("/api/runtime/startup", "/babelapi/runtime/startup"):
            # Kullanıcı başlangıç uygulamaları (Görev Yöneticisi); belirteç kapılı.
            self._send(200, collect_startup()[0])
        elif path in ("/api/runtime/files/search", "/babelapi/runtime/files/search"):
            # Ev dizini altında sınırlı dosya araması (Başlat); belirteç kapılı.
            qs = urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query)
            result, error = search_host_files((qs.get("q") or [""])[0], (qs.get("root") or [""])[0])
            if error:
                self._send(400, {"error": error})
            else:
                self._send(200, result)
        elif path == "/v1/models":
            self._send(200, {"models": ["llama3.2", "qwen2.5:7b", "phi3", "nucleus-local"]})
        elif path == "/log":
            self._send(200, {"log": LOG})
        elif path in ("/api/store-proxy", "/babelapi/store-proxy"):
            # Mağaza katalog proxy'si (ISO tarafı — web demosundaki vite
            # middleware ile aynı semantik): whitelist dışına ve http'ye
            # karşı dürüst {ok:false} döner; ayna modu her zaman yedektir.
            qs = urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query)
            raw = (qs.get("url") or [""])[0]
            res = {"ok": False, "error": "url yok"}
            try:
                error = store_proxy_error(raw) if raw else "url yok"
                if error:
                    res = {"ok": False, "error": error}
                else:
                    req = urllib.request.Request(raw, headers={"user-agent": "BabelOS-Store-Proxy/1.0"})
                    with STORE_OPENER.open(req, timeout=8) as resp:
                        body = resp.read(200000).decode("utf-8", "replace")
                        m = re.search(r"<title[^>]*>([^<]{1,200})</title>", body, re.I)
                        res = {"ok": 200 <= resp.status < 300, "status": resp.status,
                               "title": (m.group(1).strip() if m else ""), "url": raw}
            except Exception as e:
                res = {"ok": False, "error": str(e)}
            self._send(200, res)
        elif path in ("/api/crx-fetch", "/babelapi/crx-fetch"):
            # CRX indirme zinciri (Chrome Web Store → .bext): URL istemciden
            # değil sabit Google şablonundan kurulur (SSRF yok); kimlik
            # [a-p]{32}, boyut 16 MB ile sınırlı. Yanıt ikili bayttır.
            from urllib.parse import urlparse, parse_qs
            import urllib.request as _u
            import re as _re
            qs = parse_qs(urlparse(self.path).query)
            ext_id = (qs.get("id") or [""])[0]
            if not _re.fullmatch(r"[a-p]{32}", ext_id):
                self._send(400, {"ok": False, "error": "geçersiz uzantı kimliği"})
                return
            tgt = ("https://clients2.google.com/service/update2/crx?response=redirect"
                   "&prodversion=120.0.0.0&acceptformat=crx2,crx3&x=id%3D" + ext_id + "%26uc")
            try:
                req = _u.Request(tgt, headers={"user-agent": "BabelOS-Store-Proxy/1.0"})
                with _u.urlopen(req, timeout=20) as resp:
                    body = resp.read(16777217)
                    if len(body) > 16777216:
                        self._send(413, {"ok": False, "error": "CRX boyut sınırı"})
                        return
                    self.send_response(200)
                    self.send_header("Content-Type", "application/octet-stream")
                    self.send_header("Content-Length", str(len(body)))
                    self.end_headers()
                    self.wfile.write(body)
            except Exception as e:
                self._send(502, {"ok": False, "error": str(e)})
        else:
            self._send(404, {"error": "bilinmeyen yol"})

    def do_POST(self):
        if not self._admit():
            return
        if not self._token_ok():
            self._reject(401, "yetkisiz: babeld oturum belirteci gerekli")
            return
        path = self.path.split("?")[0]
        if path in ("/api/runtime/storage/mount", "/babelapi/runtime/storage/mount", "/api/runtime/storage/unmount", "/babelapi/runtime/storage/unmount"):
            # Gövde önce okunur: okunmamış gövdeli erken yanıtlar bağlantıyı zehirler (artakalan sonraki isteği bozar).
            try:
                length = int(self.headers.get("Content-Length", 0))
                if length <= 0 or length > 1024:
                    self._reject(413, "istek boyutu sınırı", DRAIN_BYTES)
                    return
                raw = self.rfile.read(length)
            except Exception:
                self._send(400, {"error": "geçersiz istek"})
                return
            if self.headers.get("Origin") != "null":
                self._send(403, {"error": "yalnız yerel BabelOS oturumu"})
                return
            if self.headers.get("Content-Type", "").split(";")[0].strip().lower() != "application/json":
                self._send(415, {"error": "application/json gerekli"})
                return
            try:
                payload = json.loads(raw.decode("utf-8"))
            except Exception:
                self._send(400, {"error": "geçersiz istek"})
                return
            action = "mount" if path.endswith("/mount") else "unmount"
            if not isinstance(payload, dict) or set(payload) != {"device", "confirm"} or payload.get("confirm") is not True:
                self._send(400, {"error": "device ve açık confirm=true gerekli"})
                return
            result, error = operate_block_device(payload.get("device"), action)
            if error:
                self._send(409, {"error": error})
            else:
                self._send(200, result)
            return

        if path in ("/api/runtime/bluetooth/power", "/babelapi/runtime/bluetooth/power",
                    "/api/runtime/bluetooth/connect", "/babelapi/runtime/bluetooth/connect",
                    "/api/runtime/audio/volume", "/babelapi/runtime/audio/volume",
                    "/api/runtime/audio/mute", "/babelapi/runtime/audio/mute",
                    "/api/runtime/audio/default", "/babelapi/runtime/audio/default",
                    "/api/runtime/update/check", "/babelapi/runtime/update/check",
                    "/api/runtime/update/frequency", "/babelapi/runtime/update/frequency"):
            # Gövde önce okunur: okunmamış gövdeli erken yanıtlar bağlantıyı zehirler.
            try:
                length = int(self.headers.get("Content-Length", 0))
                if length <= 0 or length > 1024:
                    self._reject(413, "istek boyutu sınırı", DRAIN_BYTES)
                    return
                raw = self.rfile.read(length)
            except Exception:
                self._send(400, {"error": "geçersiz istek"})
                return
            if self.headers.get("Origin") != "null":
                self._send(403, {"error": "yalnız yerel BabelOS oturumu"})
                return
            if self.headers.get("Content-Type", "").split(";")[0].strip().lower() != "application/json":
                self._send(415, {"error": "application/json gerekli"})
                return
            try:
                payload = json.loads(raw.decode("utf-8"))
            except Exception:
                self._send(400, {"error": "geçersiz istek"})
                return
            if not isinstance(payload, dict) or payload.get("confirm") is not True:
                self._send(400, {"error": "açık confirm=true gerekli"})
                return
            route = path.replace("/babelapi/", "/api/", 1)
            if route.endswith("/update/check"):
                if set(payload) != {"confirm"}:
                    self._send(400, {"error": "yalnız confirm=true gerekli"})
                    return
                result, error = run_update_check()
            elif route.endswith("/update/frequency"):
                freq = payload.get("frequency")
                if set(payload) != {"frequency", "confirm"} or freq not in ("6h", "daily", "weekly", "off"):
                    self._send(400, {"error": "frequency 6h/daily/weekly/off gerekli"})
                    return
                result, error = set_update_frequency(freq)
            elif route.endswith("/bluetooth/power"):
                if set(payload) != {"power", "confirm"} or not isinstance(payload.get("power"), bool):
                    self._send(400, {"error": "power true/false gerekli"})
                    return
                result, error = bluetooth_power(payload["power"])
            elif route.endswith("/bluetooth/connect"):
                if set(payload) != {"address", "connect", "confirm"} or not isinstance(payload.get("address"), str) or not isinstance(payload.get("connect"), bool):
                    self._send(400, {"error": "address ve connect gerekli"})
                    return
                result, error = bluetooth_connect(payload["address"], payload["connect"])
            elif route.endswith("/audio/volume"):
                vol = payload.get("volume")
                if set(payload) != {"kind", "name", "volume", "confirm"} or payload.get("kind") not in ("sink", "source") or not isinstance(payload.get("name"), str) or isinstance(vol, bool) or not isinstance(vol, int) or vol < 0 or vol > 150:
                    self._send(400, {"error": "kind, name ve 0-150 arası volume gerekli"})
                    return
                result, error = audio_volume(payload["kind"], payload["name"], vol)
            elif route.endswith("/audio/mute"):
                if set(payload) != {"kind", "name", "muted", "confirm"} or payload.get("kind") not in ("sink", "source") or not isinstance(payload.get("name"), str) or not isinstance(payload.get("muted"), bool):
                    self._send(400, {"error": "kind, name ve muted gerekli"})
                    return
                result, error = audio_mute(payload["kind"], payload["name"], payload["muted"])
            else:
                if set(payload) != {"kind", "name", "confirm"} or payload.get("kind") not in ("sink", "source") or not isinstance(payload.get("name"), str):
                    self._send(400, {"error": "kind ve name gerekli"})
                    return
                result, error = audio_default(payload["kind"], payload["name"])
            if error:
                self._send(409, {"error": error})
            else:
                self._send(200, result)
            return

        if path in ("/api/runtime/processes/kill", "/babelapi/runtime/processes/kill"):
            # Gövde önce okunur: okunmamış gövdeli erken yanıtlar bağlantıyı zehirler.
            try:
                length = int(self.headers.get("Content-Length", 0))
                if length <= 0 or length > 1024:
                    self._reject(413, "istek boyutu sınırı", DRAIN_BYTES)
                    return
                raw = self.rfile.read(length)
            except Exception:
                self._send(400, {"error": "geçersiz istek"})
                return
            if self.headers.get("Origin") != "null":
                self._send(403, {"error": "yalnız yerel BabelOS oturumu"})
                return
            if self.headers.get("Content-Type", "").split(";")[0].strip().lower() != "application/json":
                self._send(415, {"error": "application/json gerekli"})
                return
            try:
                payload = json.loads(raw.decode("utf-8"))
            except Exception:
                self._send(400, {"error": "geçersiz istek"})
                return
            if not isinstance(payload, dict) or set(payload) != {"pid", "confirm"} or payload.get("confirm") is not True:
                self._send(400, {"error": "pid ve açık confirm=true gerekli"})
                return
            pid = payload.get("pid")
            if isinstance(pid, bool) or not isinstance(pid, int):
                self._send(400, {"error": "pid sayı olmalı"})
                return
            result, error = kill_process(pid)
            if error:
                self._send(409, {"error": error})
            else:
                self._send(200, result)
            return

        if path in ("/api/runtime/startup/toggle", "/babelapi/runtime/startup/toggle"):
            # Başlangıç kaydını etkinleştir/devre dışı bırak: yalnız yerel oturum + confirm.
            try:
                length = int(self.headers.get("Content-Length", 0))
                if length <= 0 or length > 1024:
                    self._reject(413, "istek boyutu sınırı", DRAIN_BYTES)
                    return
                raw = self.rfile.read(length)
            except Exception:
                self._send(400, {"error": "geçersiz istek"})
                return
            if self.headers.get("Origin") != "null":
                self._send(403, {"error": "yalnız yerel BabelOS oturumu"})
                return
            if self.headers.get("Content-Type", "").split(";")[0].strip().lower() != "application/json":
                self._send(415, {"error": "application/json gerekli"})
                return
            try:
                payload = json.loads(raw.decode("utf-8"))
            except Exception:
                self._send(400, {"error": "geçersiz istek"})
                return
            if not isinstance(payload, dict) or set(payload) != {"id", "enabled", "confirm"} or payload.get("confirm") is not True:
                self._send(400, {"error": "id, enabled ve açık confirm=true gerekli"})
                return
            if not isinstance(payload.get("enabled"), bool):
                self._send(400, {"error": "enabled boolean olmalı"})
                return
            result, error = set_startup_enabled(payload.get("id"), payload["enabled"])
            if error:
                self._send(409, {"error": error})
            else:
                self._send(200, result)
            return

        if path in ("/api/runtime/clamav/quarantine",  "/babelapi/runtime/clamav/quarantine"):
            try:
                n = int(self.headers.get("Content-Length", 0))
                if n <= 0 or n > 4096:
                    self._reject(413, "istek boyutu sınırı", DRAIN_BYTES)
                    return
                raw = self.rfile.read(n)
                if len(raw) != n:
                    self.close_connection = True
                    self._send(400, {"error": "eksik istek gövdesi"})
                    return
            except Exception:
                self.close_connection = True
                self._send(400, {"error": "geçersiz istek boyutu"})
                return
            if self.headers.get("Origin") != "null":
                self._send(403, {"error": "yalnız yerel BabelOS oturumu"})
                return
            if self.headers.get("Content-Type", "").split(";")[0].strip().lower() != "application/json":
                self._send(415, {"error": "application/json gerekli"})
                return
            try:
                payload = json.loads(raw.decode("utf-8"))
            except Exception:
                self._send(400, {"error": "geçersiz istek"})
                return
            if not isinstance(payload, dict) or set(payload) != {"path", "confirm"} or payload.get("confirm") is not True or not isinstance(payload.get("path"), str):
                self._send(400, {"error": "path ve açık confirm=true gerekli"})
                return
            supplied = payload["path"].strip()
            candidate = supplied if os.path.isabs(supplied) else os.path.join(ROOT, supplied)
            if os.path.islink(candidate):
                self._send(400, {"error": "sembolik bağlantılar karantinaya alınamaz"})
                return
            target = os.path.realpath(candidate)
            try:
                if os.path.commonpath([ROOT, target]) != ROOT:
                    self._send(403, {"error": "tarama yolu kullanıcı kökünün dışında"})
                    return
            except ValueError:
                self._send(403, {"error": "geçersiz tarama yolu"})
                return
            if target == ROOT or not os.path.isfile(target):
                self._send(400, {"error": "karantina için kullanıcı dizinindeki normal dosyayı seçin"})
                return
            result, error = quarantine_detected_file(target)
            if error:
                code = 503 if error.startswith(("ClamAV kurulu değil", "İmza veritabanı yok")) else 409
                self._send(code, {"error": error})
                return
            self._send(200, result)
            return

        if path.startswith("/api/runtime/clamav/quarantine/") or path.startswith("/babelapi/runtime/clamav/quarantine/"):
            parts = path.rstrip("/").split("/")
            qid = parts[-2] if len(parts) >= 2 and parts[-1] == "restore" else ""
            try:
                n = int(self.headers.get("Content-Length", 0))
                if n <= 0 or n > 1024:
                    self._reject(413, "istek boyutu sınırı", DRAIN_BYTES)
                    return
                raw = self.rfile.read(n)
                if len(raw) != n:
                    self.close_connection = True
                    self._send(400, {"error": "eksik istek gövdesi"})
                    return
                payload = json.loads(raw.decode("utf-8"))
            except Exception:
                self.close_connection = True
                self._send(400, {"error": "geçersiz istek"})
                return
            if self.headers.get("Origin") != "null":
                self._send(403, {"error": "yalnız yerel BabelOS oturumu"})
                return
            if self.headers.get("Content-Type", "").split(";")[0].strip().lower() != "application/json":
                self._send(415, {"error": "application/json gerekli"})
                return
            if not qid or payload != {"confirm": True}:
                self._send(400, {"error": "restore kimliği ve confirm=true gerekli"})
                return
            result, error = restore_quarantined_file(qid)
            self._send(409 if error else 200, {"error": error} if error else result)
            return

        if path in ("/api/runtime/clamav/scan", "/babelapi/runtime/clamav/scan"):
            # Explicit, non-destructive scans only; no caller command, no root path,
            # jail to babeld's configured user root, bounded argv and runtime.
            try:
                n = int(self.headers.get("Content-Length", 0))
                if n <= 0 or n > 4096:
                    self._reject(413, "istek boyutu sınırı", DRAIN_BYTES)
                    return
                raw = self.rfile.read(n)
                if len(raw) != n:
                    self.close_connection = True
                    self._send(400, {"error": "eksik istek gövdesi"})
                    return
            except Exception:
                self.close_connection = True
                self._send(400, {"error": "geçersiz istek boyutu"})
                return
            if self.headers.get("Origin") != "null":
                self._send(403, {"error": "yalnız yerel BabelOS oturumu"})
                return
            if self.headers.get("Content-Type", "").split(";")[0].strip().lower() != "application/json":
                self._send(415, {"error": "application/json gerekli"})
                return
            try:
                payload = json.loads(raw.decode("utf-8"))
            except Exception:
                self._send(400, {"error": "geçersiz istek"})
                return
            if not isinstance(payload, dict) or set(payload) != {"path"} or not isinstance(payload["path"], str):
                self._send(400, {"error": "yalnız path parametresi kabul edilir"})
                return
            supplied = payload["path"].strip()
            if not supplied or len(supplied) > 2048:
                self._send(400, {"error": "geçersiz tarama yolu"})
                return
            candidate = supplied if os.path.isabs(supplied) else os.path.join(ROOT, supplied)
            target = os.path.realpath(candidate)
            try:
                if os.path.commonpath([ROOT, target]) != ROOT:
                    self._send(403, {"error": "tarama yolu kullanıcı kökünün dışında"})
                    return
            except ValueError:
                self._send(403, {"error": "geçersiz tarama yolu"})
                return
            if target == ROOT or not os.path.exists(target) or not (os.path.isfile(target) or os.path.isdir(target)):
                self._send(400, {"error": "kök dizin taranamaz; var olan dosya veya alt dizin seçin"})
                return
            result, error = scan_with_clamav(target)
            if error:
                self._send(503, {"error": error})
                return
            self._send(200, result)
            return

        if path in ("/api/runtime/clamav/scan-upload", "/babelapi/runtime/clamav/scan-upload"):
            # Browser-selected file bytes: bounded, local-only, temporary non-executable file.
            try:
                n = int(self.headers.get("Content-Length", 0))
                if n <= 0 or n > 20 * 1024 * 1024:
                    self._reject(413, "dosya 20 MiB sınırını aşıyor veya boş", DRAIN_BYTES)
                    return
                raw = self.rfile.read(n)
                if len(raw) != n:
                    self.close_connection = True
                    self._send(400, {"error": "eksik dosya verisi"})
                    return
            except Exception:
                self.close_connection = True
                self._send(400, {"error": "geçersiz dosya boyutu"})
                return
            if self.headers.get("Origin") != "null":
                self._send(403, {"error": "yalnız yerel BabelOS oturumu"})
                return
            if self.headers.get("Content-Type", "").split(";")[0].strip().lower() != "application/octet-stream":
                self._send(415, {"error": "application/octet-stream gerekli"})
                return
            temp_path = None
            try:
                fd, temp_path = tempfile.mkstemp(prefix="babel-guard-", suffix=".upload", dir="/tmp")
                os.fchmod(fd, 0o600)
                with os.fdopen(fd, "wb") as temp_file:
                    temp_file.write(raw)
                result, error = scan_with_clamav(temp_path)
                if error:
                    self._send(503, {"error": error})
                    return
                self._send(200, result)
            except OSError:
                self._send(500, {"state": "error", "error": "geçici tarama dosyası oluşturulamadı"})
            finally:
                if temp_path:
                    try:
                        os.unlink(temp_path)
                    except OSError:
                        pass
            return

        if path in ("/api/runtime/wine/install", "/babelapi/runtime/wine/install"):
            # Installation is a fixed pkexec helper, never a caller-supplied command.
            # Require the local file-origin app; pkexec provides native admin auth.
            try:
                n = int(self.headers.get("Content-Length", 0))
                if n < 0 or n > 1024:
                    self._reject(413, "istek boyutu sınırı", DRAIN_BYTES)
                    return
                raw = self.rfile.read(n)
            except Exception:
                self.close_connection = True
                self._send(400, {"error": "geçersiz istek boyutu"})
                return
            if self.headers.get("Origin") != "null":
                self._send(403, {"error": "yalnız yerel BabelOS oturumu"})
                return
            if (self.headers.get("Content-Type", "").split(";")[0].strip().lower() != "application/json"):
                self._send(415, {"error": "application/json gerekli"})
                return
            try:
                payload = json.loads(raw.decode() or "{}")
            except Exception:
                self._send(400, {"error": "geçersiz JSON"})
                return
            if payload != {}:
                self._send(400, {"error": "parametre kabul edilmez"})
                return
            task_id, error = start_wine_install()
            if error:
                code = 429 if error == "rate_limited" else 409
                self._send(code, {"error": error})
                return
            self._send(202, {"id": task_id, "state": "authorizing"})
            return

        limits = {"/v1/chat": MAX_CHAT_BYTES, "/v1/config": MAX_CONFIG_BYTES}
        if path not in limits:
            self._reject(404, "bilinmeyen yol")
            return
        try:
            n = int(self.headers.get("Content-Length", 0))
        except ValueError:
            n = -1
        if n < 0 or n > limits[path]:
            self._reject(413, "istek boyutu sınırı", DRAIN_BYTES)
            return
        try:
            payload = json.loads(self.rfile.read(n).decode("utf-8") or "{}")
        except Exception:
            return self._send(400, {"error": "geçersiz JSON"})
        if not isinstance(payload, dict):
            return self._send(400, {"error": "JSON nesnesi gerekli"})
        if path == "/v1/chat":
            messages = payload.get("messages", [])
            if not isinstance(messages, list) or not all(isinstance(m, dict) for m in messages):
                return self._send(400, {"error": "messages bir nesne listesi olmalı"})
            self._send(200, answer(messages, payload.get("files"), payload.get("tools", True)))
            return
        global OPENAI_BASE, OPENAI_KEY
        base = payload.get("openaiBase", OPENAI_BASE)
        key = payload.get("openaiKey", OPENAI_KEY)
        models = payload.get("models", {})
        if (not isinstance(base, str) or (base and not base.startswith(("https://", "http://")))
                or not isinstance(key, str) or not isinstance(models, dict)
                or not all(isinstance(v, str) for v in models.values())):
            return self._send(400, {"error": "geçersiz yapılandırma"})
        OPENAI_BASE, OPENAI_KEY = base, key
        MODEL.update(models)
        self._send(200, {"ok": True})

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--http", default="127.0.0.1:1777")
    ap.add_argument("--root", default=os.environ.get("HOME", "/"))
    ap.add_argument("--openai-base", default="")
    ap.add_argument("--openai-key", default="")
    ap.add_argument("--token-file", default=os.environ.get("BABELD_TOKEN_FILE") or default_token_file())
    ap.add_argument("--diagnose", action="store_true", help="salt-okunur tanılama JSON'u basıp çıkar")
    args = ap.parse_args()
    OPENAI_BASE, OPENAI_KEY = args.openai_base, args.openai_key
    ROOT = os.path.realpath(os.path.expanduser(args.root))
    if args.diagnose:
        print(json.dumps(collect_diagnostics(), ensure_ascii=False, indent=2))
        raise SystemExit(0)
    host, port = args.http.rsplit(":", 1)
    srv = ThreadingHTTPServer((host, int(port)), Handler)
    actual = srv.server_address[1]
    srv.allowed_hosts = allowed_host_headers(host, actual)
    TOKEN = load_or_create_token(args.token_file)  # bind başarılıysa yaz
    log("babeld " + VERSION + " dinliyor: http://" + host + ":" + str(actual) + " kök=" + ROOT)
    log("oturum belirteci: " + args.token_file)
    srv.serve_forever()
`;

const HYPRLAND = `-- BabelOS Wayland kabuğu (Hyprland ≥ 0.57, Lua yapılandırması).
-- Sistem geneli dosya: /etc/xdg/hypr/hyprland.lua. Kişisel ayar için
-- ~/.config/hypr/hyprland.lua olarak kopyalayıp düzenleyin.

hl.monitor({ output = "", mode = "preferred", position = "auto", scale = 1 })

hl.env("XDG_CURRENT_DESKTOP", "BabelOS")
hl.env("QT_QPA_PLATFORMTHEME", "qt6ct")
-- Flatpak user/system exports: Wofi can discover installed app .desktop entries.
hl.env("XDG_DATA_DIRS", os.getenv("HOME") .. "/.local/share/flatpak/exports/share:/var/lib/flatpak/exports/share:/usr/local/share:/usr/share")

hl.config({
  general = {
    gaps_in = 8,
    gaps_out = 14,
    border_size = 1,
    col = { active_border = { colors = { "rgba(7c5cffee)", "rgba(00e5c0ee)" }, angle = 45 } },
  },
  decoration = {
    rounding = 14,
    blur = { enabled = true, size = 10, passes = 3 },
  },
  input = {
    kb_layout = "tr",
    follow_mouse = 1,
    -- Dokunmatik ekran/tablet (libinput): boş output = tüm monitörlerde etkin.
    touchdevice = { output = "" },
  },
})

-- babeld systemd kullanıcı hizmetidir (/etc/systemd/user/babeld.service);
-- ağ hizmetleri sistem düzeyinde etkinleştirilir. Burada sudo kullanılmaz.
hl.on("hyprland.start", function()
  hl.exec_cmd("/usr/lib/polkit-gnome/polkit-gnome-authentication-agent-1")
  hl.exec_cmd("systemctl --user start pipewire.socket pipewire-pulse.socket wireplumber.service")
  hl.exec_cmd("waybar")
  -- Web kabuğu kiosk: babeld oturum belirteciyle, tam ekran (yapı testi: tests/kit.test.ts)
  hl.exec_cmd("babel-shell --start-fullscreen --no-first-run --disable-session-crashed-bubble")
end)

hl.bind("SUPER + Return", hl.dsp.exec_cmd("foot"))
hl.bind("SUPER + E", hl.dsp.exec_cmd("babel-shell --start-fullscreen"))
hl.bind("SUPER + Q", hl.dsp.window.close())
hl.bind("SUPER + M", hl.dsp.exit())
hl.bind("SUPER + SPACE", hl.dsp.exec_cmd("wofi --show drun"))
hl.bind("SUPER + V", hl.dsp.window.float({ action = "toggle" }))
hl.bind("SUPER + F", hl.dsp.window.fullscreen())
`;

const PAGES_YML = `name: Deploy BabelOS Web

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: true

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 26
          cache: npm
      - run: npm ci || npm install
      # Repo alt dizinine yayınlanıyorsa base yolunu CI'da yamala:
      - name: Patch vite base for sub-path hosting
        run: |
          if [ -n "\${{ vars.PAGES_BASE }}" ]; then
            sed -i "s|base: \"\"|base: '\${{ vars.PAGES_BASE }}'|" vite.config.ts || true
            sed -i "s|defineConfig({{|defineConfig({ base: '\${{ vars.PAGES_BASE }}',|\\n|" vite.config.ts || true
          fi
      - run: npm run build
      - name: Single-file fallback
        run: |
          if [ ! -f dist/index.html ]; then echo "dist/index.html yok"; exit 1; fi
          cp dist/index.html dist/404.html || true
      - uses: actions/upload-pages-artifact@v5
        with:
          path: dist
  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
    steps:
      - id: deployment
        uses: actions/deploy-pages@v5
`;

const ISO_YML = `name: Build BabelOS ISO

on:
  workflow_dispatch:
  push:
    branches: [main]
    paths: ["babelos-profile/**", "babeld/**", "shell/**", "web/**", "build.sh"]

jobs:
  iso:
    runs-on: ubuntu-latest
    container:
      image: archlinux:base-devel
      options: --privileged
    steps:
      - name: Bağımlılıklar
        run: |
          pacman -Syu --noconfirm git archiso qemu-desktop
      - uses: actions/checkout@v7
      - name: ISO derle
        run: |
          chmod +x build.sh
          ./build.sh babelos-profile out
      - name: Artifact yükle
        uses: actions/upload-artifact@v7
        with:
          name: babelos-iso
          path: out/*.iso
      # Release'de yayınlamak istersen aşağıyı aç (halka açık depoda ücretsiz):
      # - uses: softprops/action-gh-release@v2
      #   with: { files: out/*.iso }
`;

const ARCH_MD = `# BabelOS Mimari

\`\`\`
┌────────────────────────────────────────────────────────────┐
│  Uygulamalar   Zeka · Terminal · Kod · Dosyalar · Fabrika  │
├────────────────────────────────────────────────────────────┤
│  babel-shell  pencere yöneticisi · dock · bildirim        │
├────────────────────────────────────────────────────────────┤
│  babeld       sağlayıcı yönlendirme · socket/HTTP API     │
├────────────────────────────────────────────────────────────┤
│  nucleus       çevrimdışı deterministik zeka (ağ gerekmez) │
├────────────────────────────────────────────────────────────┤
│  babel-kernel süreç tablosu · vfs · izolasyon · zamanlayıcı│
└────────────────────────────────────────────────────────────┘
\`\`\`

## Web kabuğu
- **Tek dosya**: \`vite-plugin-singlefile\` → \`dist/index.html\` (~1 dosya, CDN bağımlılığı sadece zeka sağlayıcıları).
- **Kalıcılık**: sanal disk \`localStorage\`'ta; sıfırlanabilir.
- **Sandbox**: kullanıcı kodu \`allow-scripts\` iframe'inde koşar, \`postMessage\` ile çıktı akar.

## Gerçek sistem
- **babeld v1**: stdlib Python daemon, 127.0.0.1:1777 — HTTP + WebSocket akış (\`/v1/stream\`), salt-okunur araç çağrısı (list_dir / read_file, --root hapsi), @dosya bağlamı. Sağlayıcı sırası konfigüre edilebilir.
- **Yerel erişim sınırı**: babeld oturumdaki kullanıcının \`systemd --user\` hizmetidir; \`/health\` dışındaki her istek \`$XDG_RUNTIME_DIR/babeld.token\` (0600) belirtecini ister, web sayfalarının (http/https kökenli) istekleri ve yabancı \`Host\` başlıkları reddedilir. Kabuk belirteci \`babel-shell\` ile, CLI dosyadan alır.
- **Nucleus**: Ollama ve bulut yoksa devreye giren kural tabanlı motor; sistem asla ölü zekayla kalmaz.
- **Ollama**: tamamen yerel ve ücretsiz; \`ollama pull llama3.2\` ile 2 GB model.
`;

const INSTALL_MD = `# Kurulum

## 1) Web demosu (hiçbir şey kurmadan)
GitHub Pages veya herhangi bir statik host: \`dist/index.html\` dosyasını aç.
Tarayıcıda tam sistem çalışır; yalnızca bulut zeka için internet gerekir.

\`\`\`bash
git clone https://github.com/<kullanıcı>/babelos && cd babelos
npm install && npm run build
# dist/index.html → GitHub Pages / Netlify / Cloudflare Pages (hepsi ücretsiz)
\`\`\`

## 2) Deneysel ISO ve kurulum
Bu kit deneyseldir ve gerçek donanımda doğrulanmadı. Disk kurulum betiği güvenlik için varsayılan olarak devre dışıdır; yalnızca izole bir sanal makinede deneyin.

Derleme (Arch Linux üzerinde; \`web/index.html\` = \`npm run build\` çıktısı):

\`\`\`bash
sudo ./build.sh      # out/babelos-*.iso
\`\`\`

Canlı ISO, tty1'de \`babel\` kullanıcısıyla otomatik oturum açar. Grafik sürücüsü uygunsa Hyprland ve BabelOS kabuğu başlar, değilse komut satırı açık kalır.

İzole VM'de kurulum (hedef diskteki **tüm veriler silinir**):

\`\`\`bash
sudo BABELOS_ALLOW_INSTALL=1 BABELOS_CONFIRM_DISK=/dev/vda babel-install /dev/vda
\`\`\`

Betik paket depolarına erişimi diski silmeden önce denetler, \`babel\` kullanıcısının parolasını sorar ve yönetici işlemleri için parola ister (\`sudo\`). Kurulan sistemde tty1'de giriş yaptığınızda masaüstü başlar.

## 3) CI ile derleme
Kitteki iş akışları deneysel şablonlardır; başarı veya ücretsiz kota garanti edilmez.

## Donanım gereksinimleri
- ISO denemesi: 4 GB RAM, UEFI/BIOS önyükleme
- Kalıcı kurulum: 12 GB disk, GPU önerilir (Ollama için)

## Donanım, sürücüler ve tablet/dokunmatik

- **Otomatik algılama**: Arch çekirdeği tüm donanımı hotplug ile otomatik tanır;
  \`linux-firmware\` kartların firmware dosyalarını içerir. Bluetooth (\`bluez\`),
  dokunmatik (\`libinput\`) ve ses (\`sof-firmware\`) ISO'da hazır kuruludur.
- **Donanım raporu**: canlı ortamda \`babel-hwreport\` — lspci/lsusb/hwinfo/libinput
  çıktısını \`~/donanim-raporu.txt\` yazar (sürücü + dokunmatik aygıtlar dahil).
- **NVIDIA**: \`babel-install /dev/sdX --nvidia\` NVIDIA'nın açık çekirdek modülünü
  (\`nvidia-open\`, Turing ve sonrası) kurar; varsayılan: Nouveau.
- **Tablet/dokunmatik**: Hyprland ayarında (\`/etc/xdg/hypr/hyprland.lua\`)
  dokunmatik girişi tüm monitörlerde etkindir; ekran dönüşü \`hyprctl\` ile ayarlanır.
`;

const FREE_MD = `# Ücretsiz sağlayıcı rehberi

Tümleştirme sırası (ilk çalışan kazanır):

1. **Ollama (yerel)** — \`curl -fsSL https://ollama.com/install.sh | sh\` → \`ollama pull llama3.2\`.
   Anahtar yok, ücret yok, internet gerekmez. Daemon 11434'te dinler.
2. **Puter.js (tarayıcı)**: \`https://js.puter.com/v2/\`.
   Yalnızca seçilip istek gönderildiğinde yüklenir; kullanım ücretli olabilir.
   Masaüstü animasyonunda ve yerel modda kullanılmaz.
3. **Groq / OpenRouter :free** — ücretsiz anahtar; BabelOS "Uyumlu uç nokta" modunda
   \`https://api.groq.com/openai/v1\` veya \`https://openrouter.ai/api/v1\` girilir.
4. **Nucleus** — hiçbiri yoksa çalışan gömülü motor. Sistem hiçbir koşulda zekasız kalmaz.

> Tarayıcıdan doğrudan çağrılabilen ve ücretsiz servisler:
> **Open-Meteo** (hava durumu, anahtar yok), **r.jina.ai** (okuma modu proxy),
> **DuckDuckGo HTML** (arama). Hepsi BabelOS'ta halihazırda kullanılıyor.
`;

const FLATPAK_MD = `# BabelOS optional Flatpak apps

Flatpak stays out of the base ISO. On an installed Arch-based BabelOS system, install the optional runtime with a normal signed full-system transaction:

\`\`\`bash
sudo pacman -Syu --needed flatpak
babel-flatpak list
babel-flatpak install firefox
babel-flatpak run firefox
babel-flatpak update
babel-flatpak remove firefox
\`\`\`

The first app install adds only the official Flathub user remote from \`https://dl.flathub.org/repo/flathub.flatpakrepo\`. Flatpak verifies that configured remote; installation stays interactive so the user can review and confirm. The launcher accepts fixed aliases only: Firefox (\`org.mozilla.firefox\`), VLC (\`org.videolan.VLC\`), GIMP (\`org.gimp.GIMP\`), and LibreOffice (\`org.libreoffice.LibreOffice\`). It does not accept arbitrary app IDs, URLs, or shell commands. Apps install for the current user, not system-wide. Log out and back in after installing Flatpak so Hyprland refreshes Flatpak export paths; installed desktop entries can then appear in Wofi with Super+Space. You can also launch through \`babel-flatpak run <alias>\`.

Review declared permissions before launch: \`flatpak info --show-permissions org.mozilla.firefox\`. Flatpak sandboxing does not make every app harmless; review app permissions and the publisher/remote. The static GitHub Pages demo cannot install host packages or launch host processes. Windows EXE execution remains gated pending Wine sandbox review; Android apps require a separately validated Waydroid runtime.
`;

const BABEL_SHELL = `#!/usr/bin/env bash
# BabelOS web kabuğunu babeld oturum belirteciyle açar. Belirteç komut
# satırında (ps) görünmesin diye 0600 izinli bir başlatma sayfasıyla verilir.
set -euo pipefail

SHELL_URL="\${BABEL_SHELL_URL:-file:///opt/babel/web-demo/index.html}"
RUNTIME="\${XDG_RUNTIME_DIR:-$HOME/.cache/babelos}"
TOKEN_FILE="\${BABELD_TOKEN_FILE:-$RUNTIME/babeld.token}"
BROWSER="\${BABEL_BROWSER:-chromium}"

# Açılışta babeld belirteci henüz yazmamış olabilir (en çok 5 sn beklenir).
for _ in $(seq 1 50); do
  [ -s "$TOKEN_FILE" ] && break
  sleep 0.1
done

url="$SHELL_URL"
TOKEN=""
if [ -r "$TOKEN_FILE" ]; then TOKEN="$(<"$TOKEN_FILE")"; fi
if [[ "$TOKEN" =~ ^[0-9a-f]{64}$ ]]; then
  mkdir -p "$RUNTIME"
  launch="$RUNTIME/babelos-launch.html"
  rm -f "$launch"
  (umask 077; printf '<!doctype html><meta charset="utf-8"><script>location.replace("%s#babeld-token=%s")</script>\\n' "$SHELL_URL" "$TOKEN" >"$launch")
  url="file://$launch"
else
  echo "babel-shell: babeld oturum belirteci yok; yerel hizmet özellikleri kapalı." >&2
fi
exec "$BROWSER" --app="$url" --ozone-platform-hint=auto "$@"
`;

const SESSION_PROFILE = `# BabelOS: tty1'de giriş yapan kullanıcı için Wayland oturumunu başlatır.
# Oturum açılamazsa (ör. GPU sürücüsü yok) komut satırı açık kalır; döngü olmaz.
if [ "$(id -u)" -ne 0 ] && [ -z "\${WAYLAND_DISPLAY:-}" ] && [ "$(tty)" = /dev/tty1 ] && command -v start-hyprland >/dev/null 2>&1; then
  start-hyprland || echo "BabelOS: Wayland oturumu açılamadı; komut satırındasınız."
fi
`;

const TMPFILES_CONF = `# Samba [public] paylaşım dizini (smb.conf).
d /srv/samba/public 2775 babel babel -
`;

const LIVE_SHADOW = `root::14871::::::
`;

const LIVE_SYSUSERS = `# Yalnız canlı ISO: tty1'de otomatik giriş yapan kullanıcı (parolası kilitli).
u babel 1000 "BabelOS Live" /home/babel /bin/bash
m babel wheel
`;

const LIVE_TMPFILES = `d /home/babel 0750 babel babel -
`;

const LIVE_SUDOERS = `# Yalnız canlı ISO (parolasız kullanıcı). babel-install bunu diske kopyalamaz.
babel ALL=(ALL:ALL) NOPASSWD: ALL
`;

const LIVE_AUTOLOGIN = `# Yalnız canlı ISO: tty1'de babel kullanıcısıyla otomatik giriş.
[Service]
ExecStart=
ExecStart=-/usr/bin/agetty --noreset --noclear --autologin babel - \${TERM}
`;

const LIVE_PACMAN_INIT = `# Canlı ortamda pacstrap imza doğrulayabilsin diye her açılışta anahtarlık kurulur.
[Unit]
Description=BabelOS canlı ortam pacman anahtarlığı
Requires=etc-pacman.d-gnupg.mount
After=etc-pacman.d-gnupg.mount time-sync.target

[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/usr/bin/pacman-key --init
ExecStart=/usr/bin/pacman-key --populate

[Install]
WantedBy=multi-user.target
`;

const LIVE_GNUPG_MOUNT = `[Unit]
Description=Geçici /etc/pacman.d/gnupg (yalnız canlı ortam)

[Mount]
What=tmpfs
Where=/etc/pacman.d/gnupg
Type=tmpfs
Options=mode=0755,noswap
`;

const LIVE_MIRRORS_HOOK = `# remove from airootfs!
[Trigger]
Operation = Install
Operation = Upgrade
Type = Package
Target = pacman-mirrorlist

[Action]
Description = BabelOS: HTTPS yansıları etkinleştiriliyor...
When = PostTransaction
Depends = sed
Exec = /usr/bin/sed -E -i 's/^#(Server = https:)/\\1/' /etc/pacman.d/mirrorlist
`;

const LIVE_CLEANUP_HOOK = `# remove from airootfs!
# Yalnız ISO derlemesinde gereken kancalar canlı ortamdaki pacstrap'e taşınmasın.
[Trigger]
Operation = Install
Operation = Upgrade
Operation = Remove
Type = Package
Target = *

[Action]
Description = BabelOS: ISO derleme kancaları kaldırılıyor...
When = PostTransaction
Depends = sh
Depends = coreutils
Depends = grep
Exec = /bin/sh -c "rm -- $(grep -Frl 'remove from airootfs' /etc/pacman.d/hooks/)"
`;

export function buildKit(kbLayout = "tr"): KitFile[] {
  // Lua dizgisine gömülür: yalnız XKB düzen kodu biçimi kabul edilir.
  const layout = /^[a-z]{2,10}$/.test(kbLayout) ? kbLayout : "tr";
  return [
    { path: "README.md", content: README },
    { path: "Makefile", content: MAKEFILE },
    { path: "build.sh", content: BUILD_SH },
    { path: "babelos-profile/profiledef.sh", content: PROFILEDEF },
    { path: "babelos-profile/pacman.conf", content: PACMAN_CONF },
    { path: "babelos-profile/syslinux/syslinux.cfg", content: SYSLINUX_CFG },
    { path: "babelos-profile/efiboot/loader/loader.conf", content: EFI_LOADER_CONF },
    { path: "babelos-profile/efiboot/loader/entries/babelos.conf", content: EFI_ENTRY },
    { path: "babelos-profile/packages.x86_64", content: PACKAGES },
    { path: "babelos-profile/airootfs/etc/mkinitcpio.conf.d/archiso.conf", content: MKINITCPIO_ARCHISO_CONF },
    { path: "babelos-profile/airootfs/etc/systemd/system/systemd-firstboot.service", content: FIRSTBOOT_SILENT },
    { path: "babelos-profile/airootfs/etc/hostname", content: HOSTNAME_CONF },
    { path: "babelos-profile/airootfs/etc/locale.conf", content: LOCALE_CONF },
    { path: "babelos-profile/airootfs/etc/systemd/system-preset/00-babelos.preset", content: NETWORK_PRESET },
    { path: "babelos-profile/airootfs/etc/systemd/user/babeld.service", content: BABELD_USER_SERVICE },
    { path: "babelos-profile/airootfs/etc/profile.d/babel-session.sh", content: SESSION_PROFILE },
    { path: "babelos-profile/airootfs/etc/tmpfiles.d/babelos.conf", content: TMPFILES_CONF },
    // Yalnız canlı ISO (babel-install diske kopyalamaz): kullanıcı, otomatik giriş, pacman.
    { path: "babelos-profile/airootfs/etc/shadow", content: LIVE_SHADOW },
    { path: "babelos-profile/airootfs/etc/sysusers.d/babelos-live.conf", content: LIVE_SYSUSERS },
    { path: "babelos-profile/airootfs/etc/tmpfiles.d/babelos-live.conf", content: LIVE_TMPFILES },
    { path: "babelos-profile/airootfs/etc/sudoers.d/10-babelos-live", content: LIVE_SUDOERS },
    { path: "babelos-profile/airootfs/etc/systemd/system/getty@tty1.service.d/autologin.conf", content: LIVE_AUTOLOGIN },
    { path: "babelos-profile/airootfs/etc/systemd/system/pacman-init.service", content: LIVE_PACMAN_INIT },
    { path: "babelos-profile/airootfs/etc/systemd/system/etc-pacman.d-gnupg.mount", content: LIVE_GNUPG_MOUNT },
    { path: "babelos-profile/airootfs/etc/pacman.d/hooks/uncomment-mirrors.hook", content: LIVE_MIRRORS_HOOK },
    { path: "babelos-profile/airootfs/etc/pacman.d/hooks/zzzz99-remove-custom-hooks-from-airootfs.hook", content: LIVE_CLEANUP_HOOK },
    { path: "babelos-profile/airootfs/etc/systemd/system/babel-guard-update.service", content: BABEL_GUARD_UPDATE_SERVICE },
    { path: "babelos-profile/airootfs/etc/systemd/system/babel-guard-update.timer", content: BABEL_GUARD_UPDATE_TIMER },
    { path: "babelos-profile/airootfs/etc/systemd/system/babelos-update.service", content: BABELOS_UPDATE_SERVICE },
    { path: "babelos-profile/airootfs/etc/systemd/system/babelos-update.timer", content: BABELOS_UPDATE_TIMER },
    { path: "babelos-profile/airootfs/usr/local/bin/babel-guard", content: BABEL_GUARD },
    { path: "babelos-profile/airootfs/etc/samba/smb.conf", content: SMB_CONF },
    { path: "babelos-profile/airootfs/etc/nftables.conf", content: NFT_CONF },
    { path: "babelos-profile/airootfs/usr/local/bin/babel", content: BABEL_CLI },
    { path: "babelos-profile/airootfs/usr/local/bin/babel-shell", content: BABEL_SHELL },
    { path: "babelos-profile/airootfs/usr/local/bin/babel-install", content: INSTALL_SH },
    { path: "babelos-profile/airootfs/usr/local/bin/babel-hwreport", content: HWREPORT },
    { path: "babelos-profile/airootfs/usr/local/bin/babel-runtime-wine", content: WINE_RUNTIME },
    { path: "babelos-profile/airootfs/usr/local/bin/babel-runtime-android", content: ANDROID_RUNTIME_STATUS },
    { path: "babelos-profile/airootfs/usr/local/bin/babelos-update", content: BABELOS_UPDATE },
    { path: "babelos-profile/airootfs/usr/local/bin/babel-wine", content: BABEL_WINE },
    { path: "babelos-profile/airootfs/usr/local/bin/babel-flatpak", content: BABEL_FLATPAK },
    { path: "babelos-profile/airootfs/usr/local/bin/babel-diagnose", content: BABEL_DIAGNOSE },
    { path: "babelos-profile/airootfs/usr/local/libexec/babelos-wine-install", content: WINE_PRIVILEGED_INSTALL },
    { path: "babeld/babeld.py", content: BABELD_PY },
    { path: "shell/hyprland.lua", content: HYPRLAND.replace(/kb_layout = "[^"]*"/, `kb_layout = "${layout}"`) },
    { path: ".github/workflows/pages.yml", content: PAGES_YML },
    { path: ".github/workflows/iso.yml", content: ISO_YML },
    { path: "docs/ARCHITECTURE.md", content: ARCH_MD },
    { path: "docs/INSTALL.md", content: INSTALL_MD },
    { path: "docs/FREE_PROVIDERS.md", content: FREE_MD },
    { path: "docs/FLATPAK-COMPAT.md", content: FLATPAK_MD },
    { path: "web/NOT.txt", content: "npm run build çıktısındaki dist/index.html dosyasını bu klasöre koy → tarayıcı tabanlı BabelOS Web Kabuğu ISO içinde hazır olur." },
  ];
}

export function download(filename: string, content: string, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function downloadKitZip(kbLayout = "tr") {
  const JSZip = (await import("jszip")).default;
  const zip = new JSZip();
  for (const f of buildKit(kbLayout)) zip.file(f.path, f.content);
  const blob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "babelos-build-kit.zip";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
