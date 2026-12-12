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

> Yapay zekanın *işletim sistemi* olduğu, tek dosyalık web demosu ve gerçek
> Linux tabanlı kurulum medyası olan açık kaynak proje.

Bu depoda iki ayrı ürün vardır:

1. **Web Kabuğu (\`web/\`)** — tarayıcıda çalışan, pencere yöneticisi, dosya
   sistemi, terminal ve yapay zeka daemon'u içeren BabelOS arayüzü.
   \`npm run build\` çıktısı **tek bir index.html** dosyasıdır; GitHub Pages'e
   olduğu gibi koyulabilir.
2. **Gerçek Sistem (\`babelos-profile/\`, \`babeld/\`)** — archiso profili ile
   derlenen önyüklenebilir \`.iso\`. İçinde \`babeld\` daemon'u (yerel Ollama +
   Nucleus fallback), Wayland kabuk ve disk kurulum betiği vardır.

## Hızlı başlangıç

\`\`\`bash
# 1) Web kabuğu
npm install && npm run dev        # http://localhost:5173
npm run build                     # dist/index.html → tek dosya

# 2) ISO derle (Arch tabanlı, ~25 dk)
sudo ./build.sh                   # out/babelos-0.9.2-x86_64.iso

# 3) Sanal makinede dene
make qemu

# 4) Gerçek makineye kur
sudo babel-install /dev/nvme0n1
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
VERSION  ?= 0.9.2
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
VERSION="0.9.2"

command -v archiso >/dev/null || {
  echo "[!] archiso yok: sudo pacman -S archiso"; exit 1;
}

mkdir -p "\$OUT"
echo "[*] babeld dağıtımı profile kopyalanıyor..."
mkdir -p "\$PROFILE/airootfs/opt/babel"
cp -r babeld "\$PROFILE/airootfs/opt/babel/"
cp -r web "\$PROFILE/airootfs/opt/babel/web-demo" 2>/dev/null || true

echo "[*] ISO derleniyor (bu adım 10-30 dk sürer)..."
mkarchiso -v -w work -o "\$OUT" "\$PROFILE"

ISO="\$OUT/babelos-\${VERSION}-x86_64.iso"
echo "[✓] hazır: \$ISO"
echo "    yazdırma: sudo dd if=\$ISO of=/dev/sdX bs=4M status=progress oflag=sync"
echo "    test:     make qemu"
`;

const PROFILEDEF = `#!/usr/bin/env bash
# archiso profil tanımı
set -e -u

iso_name="babelos"
iso_label="BABEL_OS"
iso_version="0.9.2"
install_dir="babel"
bootmodes=('bios.syslinux' 'uefi-x64.systemd-boot.esp' 'uefi-x64.systemd-boot.el-torito')

arch="\${arch:-x86_64}"
work_dir="\${work_dir:-/tmp/babel-build}"
out_dir="\${out_dir:-out}"
data_dir="data"

pacman_conf="pacman.conf"
airootfs_image_type="squashfs"
airootfs_image_tool_options=('-comp' 'xz' '-Xbcj' 'x86' '-b' '1M' '-Xdict-size' '75%')
bootstrap_pkg_list=""

fileformats=('efi' 'img' 'syslinux')
`;

const PACKAGES = `# BabelOS temel paket listesi (x86_64)
base
base-devel
linux
linux-firmware
mkinitcpio
networkmanager
openssh
sudo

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
ttf-jetbrains-mono-nerd

# Yapay zeka yığını
python
python-pip
ollama
ollama-cuda

# Tarayıcı tabanlı arayüz (BabelOS Web Kabuğu)
chromium

# Araçlar
git
curl
wget
jq
htop
`;

const BABELD_SERVICE = `[Unit]
Description=BabelOS Yapay Zeka Daemon (babeld)
After=network-online.target ollama.service
Wants=ollama.service

[Service]
Type=simple
ExecStart=/usr/bin/python3 /opt/babel/babeld/babeld.py --http 127.0.0.1:1777
Restart=always
RestartSec=2
User=babel
Environment=BABEL_PROVIDER_ORDER=ollama,puter,openai,nucleus
Environment=OLLAMA_HOST=http://127.0.0.1:11434

[Install]
WantedBy=multi-user.target
`;

const BABEL_CLI = `#!/usr/bin/env bash
# babel — BabelOS komut satırı zeka arayüzü
# Kullanım: babel "bu klasördeki js dosyalarını topla"
set -euo pipefail

URL="\${BABEL_URL:-http://127.0.0.1:1777}"
PROMPT="\$*"

if [ -z "\$PROMPT" ]; then
  echo "babel — kullanım: babel \"istek\""; exit 0
fi

if command -v jq >/dev/null 2>&1; then
  PAYLOAD=\$(jq -n --arg p "\$PROMPT" '{messages:[{role:"user",content:\$p}],stream:false}')
else
  PAYLOAD="{\\"messages\\":[{\\"role\\":\\"user\\",\\"content\\":\$PROMPT}],\\"stream\\":false}"
fi

curl -sN "\$URL/v1/chat" -H 'Content-Type: application/json' -d "\$PAYLOAD" \\
  | sed -n 's/.*"content":"\\([^"]*\\)".*/\\1/p' || true
echo
`;

const INSTALL_SH = `#!/usr/bin/env bash
# BabelOS disk kurulumu — tek komutla tam sistem
# Kullanım: sudo babel-install /dev/nvme0n1
set -euo pipefail

DISK="\${1:-}"
[ -z "\$DISK" ] && { echo "kullanım: babel-install /dev/sdX"; exit 1; }

echo "⚠  \$DISK üzerindeki tüm veriler silinecek. 10 sn içinde Ctrl+C ile vazgeç."
sleep 10

echo "[1/8] disk bölümleniyor..."
sgdisk --zap-all "\$DISK"
sgdisk -n 1:0:+1G -t 1:ef00 -c 1:"EFI" "\$DISK"
sgdisk -n 2:0:0    -t 2:8300 -c 2:"root" "\$DISK"

ROOT="\${DISK}2"; ESP="\${DISK}1"
[[ "\$DISK" == *"nvme"* ]] && { ROOT="\${DISK}p2"; ESP="\${DISK}p1"; }

echo "[2/8] biçimlendiriliyor..."
mkfs.fat -F32 "\$ESP"
mkfs.ext4 -F "\$ROOT"
mount "\$ROOT" /mnt
mkdir -p /mnt/boot/efi && mount "\$ESP" /mnt/boot/efi

echo "[3/8] temel sistem kuruluyor..."
pacstrap /mnt base base-devel linux linux-firmware networkmanager sudo git curl \
  python ollama hyprland waybar foot wofi mako noto-fonts ttf-jetbrains-mono-nerd chromium

genfstab -U /mnt >> /mnt/etc/fstab

echo "[4/8] babeld dağıtılıyor..."
mkdir -p /mnt/opt/babel
cp -r /opt/babel/. /mnt/opt/babel/
install -Dm755 /opt/babel/babeld/babel.py /mnt/usr/local/bin/babel

echo "[5/8] servisler etkinleştiriliyor..."
arch-chroot /mnt <<'CHROOT'
systemctl enable ollama babeld NetworkManager
useradd -m -G wheel,audio,video,babel babel || true
echo "babel ALL=(ALL) NOPASSWD: ALL" > /etc/sudoers.d/babel
CHROOT

echo "[6/8] önyükleyici..."
arch-chroot /mnt bootctl install
cat > /mnt/boot/loader/loader.conf <<'LOADER'
default babel
timeout 3
LOADER

echo "[7/8] oturum açılışına kabuk ekleniyor..."
mkdir -p /mnt/home/babel/.config/hypr
cp /opt/babel/shell/hyprland.conf /mnt/home/babel/.config/hypr/hyprland.conf

echo "[8/8] tamam. umount ve yeniden başlat:"
umount -R /mnt
echo "  → reboot yaz"
`;

const BABELD_PY = `#!/usr/bin/env python3
"""
babeld — BabelOS yapay zeka daemon'u
======================================
127.0.0.1:1777 üzerinde HTTP API sunar. Sıra:
  1) ollama  (yerel, ücretsiz, çevrimdışı)
  2) openai-uyumlu (Groq / OpenRouter :free — ücretsiz anahtarla)
  3) nucleus (gömülü deterministik motor — her koşulda çalışır)

Bağımlılık: sadece Python 3 standart kütüphanesi.
"""
import argparse, json, time, urllib.request, urllib.error
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PROVIDER_ORDER = ["ollama", "openai", "nucleus"]
OLLAMA_HOST = "http://127.0.0.1:11434"
OPENAI_BASE = ""
OPENAI_KEY = ""
MODEL = {"ollama": "llama3.2", "openai": "llama-3.3-70b-versatile"}
LOG = []

def log(msg):
    line = time.strftime("[%H:%M:%S] ") + msg
    LOG.append(line); LOG[:] = LOG[-200:]
    print(line, flush=True)

def http_json(url, payload=None, headers=None, timeout=60):
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(url, data=data, headers=headers or {"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode())

def try_ollama(messages):
    out = http_json(OLLAMA_HOST + "/api/chat",
                    {"model": MODEL["ollama"], "messages": messages, "stream": False})
    return out.get("message", {}).get("content", "")

def try_openai(messages):
    headers = {"Content-Type": "application/json"}
    if OPENAI_KEY:
        headers["Authorization"] = "Bearer " + OPENAI_KEY
    out = http_json(OPENAI_BASE.rstrip("/") + "/chat/completions",
                    {"model": MODEL["openai"], "messages": messages, "stream": False},
                    headers=headers)
    return out["choices"][0]["message"]["content"]

def nucleus(messages):
    """Ağ yoksa bile çalışan deterministik motor."""
    last = next((m["content"] for m in reversed(messages) if m["role"] == "user"), "")
    try:
        if any(ch in last for ch in "+-*/") and any(ch.isdigit() for ch in last):
            expr = "".join(c for c in last if c in "0123456789+-*/(). ")
            return str(eval(expr))  # yalnızca sayısal ifade
    except Exception:
        pass
    low = last.lower()
    if any(k in low for k in ("iso", "kurulum", "derle")):
        return ("BabelOS ISO'su: sudo ./build.sh → out/babelos-0.9.2-x86_64.iso\\n"
                "Kurulum: sudo babel-install /dev/nvme0n1")
    if any(k in low for k in ("kod", "fonksiyon", "python", "javascript")):
        return "def grupla(liste, anahtar):\\n    from collections import defaultdict\\n    d = defaultdict(list)\\n    [d[x[anahtar]].append(x) for x in liste]\\n    return dict(d)"
    return ("Yerel Nucleus motoru çalışıyor (bulut sağlayıcı kapalı). "
            "Ollama'yı başlatın: 'ollama serve' + 'ollama pull llama3.2'.")

ROUTES = {"ollama": try_ollama, "openai": try_openai, "nucleus": nucleus}

def answer(messages):
    errors = {}
    for name in PROVIDER_ORDER:
        if name == "openai" and not OPENAI_BASE:
            continue
        try:
            t0 = time.time()
            text = ROUTES[name](messages)
            log(f"sağlayıcı={name} süresi={time.time()-t0:.2f}s")
            return {"text": text, "provider": name, "ms": int((time.time()-t0)*1000)}
        except Exception as e:
            errors[name] = str(e); log(f"hata {name}: {e}")
    return {"text": nucleus(messages), "provider": "nucleus", "errors": errors}

class Handler(BaseHTTPRequestHandler):
    def _send(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET,POST,OPTIONS")
        self.end_headers()

    def do_GET(self):
        if self.path == "/health":
            ok = False
            try:
                http_json(OLLAMA_HOST + "/api/tags", timeout=2); ok = True
            except Exception:
                pass
            self._send(200, {"ok": True, "version": "0.9.2", "ollama": ok,
                             "providers": PROVIDER_ORDER, "log": LOG[-20:]})
        elif self.path == "/v1/models":
            self._send(200, {"models": ["llama3.2", "qwen2.5:7b", "phi3", "nucleus-local"]})
        elif self.path == "/log":
            self._send(200, {"log": LOG})
        else:
            self._send(404, {"error": "bilinmeyen yol"})

    def do_POST(self):
        n = int(self.headers.get("Content-Length", 0))
        try:
            payload = json.loads(self.rfile.read(n).decode() or "{}")
        except Exception as e:
            return self._send(400, {"error": str(e)})
        if self.path == "/v1/chat":
            self._send(200, answer(payload.get("messages", [])))
        elif self.path == "/v1/config":
            global OPENAI_BASE, OPENAI_KEY
            OPENAI_BASE = payload.get("openaiBase", OPENAI_BASE)
            OPENAI_KEY = payload.get("openaiKey", OPENAI_KEY)
            MODEL.update(payload.get("models", {}))
            self._send(200, {"ok": True})
        else:
            self._send(404, {"error": "bilinmeyen yol"})

    def log_message(self, *a):
        pass

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--http", default="127.0.0.1:1777")
    ap.add_argument("--openai-base", default="")
    ap.add_argument("--openai-key", default="")
    args = ap.parse_args()
    OPENAI_BASE, OPENAI_KEY = args.openai_base, args.openai_key
    host, port = args.http.rsplit(":", 1)
    log(f"babeld 0.9.2 dinliyor: http://{host}:{port}")
    ThreadingHTTPServer((host, int(port)), Handler).serve_forever()
`;

const HYPRLAND = `# BabelOS Wayland kabuğu
monitor=,preferred,auto,1

env = XDG_CURRENT_DESKTOP,BabelOS
env = QT_QPA_PLATFORMTHEME,qt6ct

decoration {
  rounding = 14
  blur { enabled = true; size = 10; passes = 3 }
}

general { gaps_in = 8; gaps_out = 14; border_size = 1; col.active_border = rgba(7c5cffee) rgba(00e5c0ee) 45deg }

input { kb_layout = tr; follow_mouse = 1 }

exec-once = /usr/bin/python3 /opt/babel/babeld/babeld.py --http 127.0.0.1:1777
exec-once = ollama serve
exec-once = waybar
exec-once = chromium --app=file:///opt/babel/web-demo/index.html --ozone-platform-hint=auto

bind = SUPER, Return, exec, foot
bind = SUPER, E, exec, chromium --app=file:///opt/babel/web-demo/index.html
bind = SUPER, Q, killactive
bind = SUPER, M, exit
bind = SUPER, SPACE, exec, wofi --show drun
bind = SUPER, V, togglefloating
bind = SUPER, F, fullscreen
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
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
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
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist
  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
`;

const ISO_YML = `name: Build BabelOS ISO

on:
  workflow_dispatch:
  push:
    branches: [main]
    paths: ["babelos-profile/**", "babeld/**", "build.sh"]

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
      - uses: actions/checkout@v4
      - name: ISO derle
        run: |
          chmod +x build.sh
          ./build.sh babelos-profile out
      - name: Artifact yükle
        uses: actions/upload-artifact@v4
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
- **babeld**: stdlib Python daemon, 127.0.0.1:1777. Sağlayıcı sırası konfigüre edilebilir.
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

## 2) ISO ile gerçek kurulum
\`\`\`bash
sudo ./build.sh                       # out/babelos-0.9.2-x86_64.iso
sudo dd if=out/babelos-*.iso of=/dev/sdX bs=4M status=progress oflag=sync
# makineyi ISO'dan başlat → kabukta:
sudo babel-install /dev/nvme0n1      # 8 adımda tam kurulum
\`\`\`

## 3) CI ile derle (kendi bilgisayarını yormadan)
GitHub → Actions → **Build BabelOS ISO** → Run workflow.
Halka açık depolarda dakika sınırsız ve ücretsizdir; ISO artifact olarak düşer.

## Donanım gereksinimleri
- ISO denemesi: 4 GB RAM, UEFI/BIOS önyükleme
- Kalıcı kurulum: 12 GB disk, GPU önerilir (Ollama için)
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

export function buildKit(): KitFile[] {
  return [
    { path: "README.md", content: README },
    { path: "Makefile", content: MAKEFILE },
    { path: "build.sh", content: BUILD_SH },
    { path: "babelos-profile/profiledef.sh", content: PROFILEDEF },
    { path: "babelos-profile/packages.x86_64", content: PACKAGES },
    { path: "babelos-profile/airootfs/etc/systemd/system/babeld.service", content: BABELD_SERVICE },
    { path: "babelos-profile/airootfs/usr/local/bin/babel", content: BABEL_CLI },
    { path: "babelos-profile/airootfs/usr/local/bin/babel-install", content: INSTALL_SH },
    { path: "babeld/babeld.py", content: BABELD_PY },
    { path: "shell/hyprland.conf", content: HYPRLAND },
    { path: ".github/workflows/pages.yml", content: PAGES_YML },
    { path: ".github/workflows/iso.yml", content: ISO_YML },
    { path: "docs/ARCHITECTURE.md", content: ARCH_MD },
    { path: "docs/INSTALL.md", content: INSTALL_MD },
    { path: "docs/FREE_PROVIDERS.md", content: FREE_MD },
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

export async function downloadKitZip() {
  const JSZip = (await import("jszip")).default;
  const zip = new JSZip();
  for (const f of buildKit()) zip.file(f.path, f.content);
  const blob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "babelos-build-kit.zip";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
