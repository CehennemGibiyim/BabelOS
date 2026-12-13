import { useState } from "react";
import { useOS } from "../os/store";
import type { WindowState } from "../os/types";
import { Markdown } from "../ui/kit";

const SECTIONS: { id: string; t: string; md: string }[] = [
  {
    id: "tanis",
    t: "Tanışma",
    md: `# BabelOS'e hoş geldin

BabelOS, tarayıcında çalışan çok dilli bir masaüstü demosudur.

## Canlı masaüstü
**Kuantum Ötesi** ve **Hiperküp** iki kurgusal makineyi canlandırır. Ekranın ortasındaki çekirdeğe tıkladığında enerji halkalara yayılır. Bu animasyon bilgisayarında çizilir ve gerçek bir kuantum işlemcisi gerektirmez.

- **Görünüm:** Sahneyi seç, hareket hızını ayarla veya saati ve simgeleri gizle.
- **Sağ alt:** Soldan sağa duraklat, sahneyi değiştir ve tam ekrana geç. Tam ekrandan çıkmak için **Esc** tuşunu kullan.
- **Hoparlör:** Makine sesi başlangıçta kapalıdır. Üst çubuktan açabilirsin.
- **Dil:** Üst çubuktaki dil menüsünü kullan. Tam açılış için güç menüsünden **Yeniden başlat** seçeneğini seç.

## Klavye kısayolları
- **Boşluk:** Masaüstü odaktayken hareketi duraklat veya sürdür.
- **⌘ / Ctrl + K** — Spotlight: uygulama ara veya zekaya sor
- **Ctrl + Alt + T** — Terminal aç
- **Enter** — gönder · **Shift + Enter** — alt satır
- Terminal: **Tab** tamamlar, **↑** geçmişi gezdirir

## Nereden başlamalı
1. **Ayarlar > Yapay zeka** bölümünde **Otomatik (yerel)** seçeneğiyle bağlantıyı test et.
2. **Uygulama Fabrikası**'na \`odak sayaç\` yaz → uygulama anında kurulur ve dock'a düşer.
3. **Terminal**'de \`neofetch\`, \`ps\`, \`df\` ve \`run /home/babel/Projeler/merhaba.js\` dene.
4. **Test Merkezi**'nde **Tümünü çalıştır** → her bileşenin gerçekten çalıştığını gör.`,
  },
  {
    id: "mimari",
    t: "Mimari",
    md: `# Mimari

\`\`\`
┌───────────────────────────────────────────────────────┐
│  Uygulamalar: Zeka · Terminal · Kod · Fabrika · Stüdyo │
├───────────────────────────────────────────────────────┤
│  babel-shell: pencere yöneticisi · dock · spotlight   │
├───────────────────────────────────────────────────────┤
│  babeld: sağlayıcı yönlendirme · otomatik fallback    │
├───────────────────────────────────────────────────────┤
│  nucleus: çevrimdışı deterministik zeka               │
├───────────────────────────────────────────────────────┤
│  çekirdek: süreç tablosu · vfs · sandbox · zamanlayıcı │
└───────────────────────────────────────────────────────┘
\`\`\`

## Web kabuğu (bu sayfa)
- **Tek dosya** çıktısı: \`dist/index.html\` — GitHub Pages'e olduğu gibi atılır, asset yolu sorunu olmaz.
- **Sanal disk** \`localStorage\`'ta kalıcıdır; sıfırlanabilir veya JSON olarak yedeklenebilir.
- **Sandbox**: kullanıcı kodu \`allow-scripts\` iframe'inde koşar, çıktı \`postMessage\` ile akar. 5 sn zaman aşımı denenir; ana iş parçacığını kilitleyen kodda garanti değildir.

## Gerçek sistem (ISO)
- **babeld** — yalnızca Python stdlib, 127.0.0.1:1777. Sağlayıcı sırası: ollama → openai → nucleus.
- **Nucleus** — hiçbir ağ yoksa çalışan kural tabanlı motor; sistem asla zekasız kalmaz.
- **babel-install** — disk bölümleme, pacstrap, bootctl, kullanıcı ve servis kurulumu.`,
  },
  {
    id: "zeka",
    t: "Ücretsiz zeka",
    md: `# Ücretsiz zeka katmanı

Canlı masaüstü bir yapay zeka sağlayıcısı kullanmaz. Sohbet için varsayılan **Otomatik (yerel)** seçeneği önce Ollama'yı dener, bulamazsa tarayıcının kural tabanlı Nucleus motoruna geçer.

| # | Sağlayıcı | Anahtar | Nerede |
| --- | --- | --- | --- |
| 1 | **Ollama** (yerel) | gerekmez | kendi bilgisayarın, çevrimdışı |
| 2 | **Puter.js** | gerekmez | isteğe bağlı, kullanıcıya ücret yansıyabilir |
| 3 | **Uyumlu uç nokta** | değişir | sağlayıcının kotasına ve ücretine bağlı |
| 4 | **Nucleus** | gerekmez | gömülü, her koşulda çalışır |

## 1) Yerel: Ollama
\`\`\`bash
curl -fsSL https://ollama.com/install.sh | sh
ollama pull llama3.2          # ~2 GB
# Ayarlar → Yapay Zeka → Ollama → "Bağlantıyı test et"
\`\`\`

## 2) Tarayıcı: Puter Cloud
Puter.js yalnızca bu sağlayıcıyı seçip bir istek gönderdiğinde yüklenir. API anahtarı gerektirmemesi, kullanımın ücretsiz olduğu anlamına gelmez. Bulut masrafı istemiyorsan yerel modda kal.

## 3) Uyumlucu uç nokta
\`Ayarlar → Yapay Zeka → Uyumlu uç nokta\` bölümüne şunları yazabilirsin:
- Groq: \`https://api.groq.com/openai/v1\` + ücretsiz anahtar
- OpenRouter: \`https://openrouter.ai/api/v1\` + \`...:free\` modelleri
- LM Studio (yerel): \`http://localhost:1234/v1\`

> Seçili sağlayıcıya ulaşılamazsa Nucleus sınırlı, kural tabanlı yanıtlar üretir.`,
  },
  {
    id: "pages",
    t: "GitHub Pages",
    md: `# GitHub Pages'e yayınlama

Derleme çıktısı **tek bir HTML dosyasıdır**; ayrıca asset yolu yoktur.

\`\`\`bash
git clone https://github.com/<kullanıcı>/babelos && cd babelos
npm install && npm run build        # dist/index.html
\`\`\`

## Otomatik dağıtım (önerilen)
1. ZIP içindeki \`.github/workflows/pages.yml\` dosyasını depo köküne koy.
2. GitHub → **Settings → Pages → Source: GitHub Actions**.
3. Push at → “Deploy BabelOS Web” çalışır → \`https://<kullanıcı>.github.io/babelos/\`

## Alt dizin base yolu
Repo \`/babelos\` altında yayınlanıyorsa CI değişkeni ekle:
\`\`\`bash
gh variable set PAGES_BASE --body "/babelos"
\`\`\`
Workflow bu değişkeni \`vite.config.ts\` içindeki \`base\` alanına CI sırasında yamalar.

## Tek dosya avantajı
- \`dist/index.html\` dosyasını bir USB'ye atıp çift tıklayarak da çalıştırabilirsin (zeka için internet gerekir).
- Netlify / Cloudflare Pages / S3 — hepsi aynı dosyayı servis eder.`,
  },
  {
    id: "iso",
    t: "ISO & kurulum",
    md: `# Gerçek ISO derleme ve kurulum

## Derleme (kendi makinen)
\`\`\`bash
sudo pacman -S archiso          # Arch tabanlı
sudo ./build.sh                 # out/babelos-0.9.2-x86_64.iso
make qemu                       # sanal makinede dene
\`\`\`

## Derleme (CI — kendi makineni yormadan)
GitHub → **Actions → Build BabelOS ISO → Run workflow**.
Halka açık depolarda CI dakikaları **ücretsizdir**; ISO artifact olarak düşer.

## USB'ye yaz
\`\`\`bash
sudo dd if=out/babelos-*.iso of=/dev/sdX bs=4M status=progress oflag=sync
\`\`\`

## Kurulum
ISO'dan başlat → kabukta:
\`\`\`bash
sudo babel-install /dev/nvme0n1
\`\`\`
Betik 8 adımda: bölümlendirme → biçimlendirme → pacstrap → babeld dağıtımı → servisler →
bootctl → Hyprland yapılandırması → bitiş.

## Kurulan bileşenler
- \`hyprland\` + \`waybar\` + \`foot\` + \`wofi\` — Wayland kabuk
- \`ollama\` + \`python\` — yerel zeka yığını
- \`chromium --app=file:///opt/babel/web-demo/index.html\` — BabelOS Web Kabuğu tam ekran`,
  },
  {
    id: "test",
    t: "Doğrulama",
    md: `# İşlerin gerçekten çalıştığını doğrula

**Test Merkezi** simülasyon yapmaz; gerçek çağrılar gönderir:

| Test | Neyi kanıtlar |
| --- | --- |
| Çekirdek & süreç tablosu | pid ataması, pencere↔süreç bağı |
| Sanal dosya sistemi | yaz → oku → sil döngüsü, kalıcılık |
| Sandbox yürütücü | kullanıcı kodunun izole iframe'de koşması |
| Yapay zeka çıkarımı | aktif sağlayıcıya gerçek istek + yanıt |
| Görsel üretimi | bulut veya yerel üretici |
| Ağ · Open-Meteo | anahtarsız gerçek HTTP |
| Kalıcılık | localStorage yaz/oku |
| Ses | tarayıcı TTS/STT erişimi |
| Uygulama Fabrikası | tek cümle → kurulu çalışan uygulama |

## Terminal senaryoları
\`\`\`
run /home/babel/Projeler/merhaba.js     # gerçek JS yürütme
cat /etc/os-release                      # sistem bilgisi
forge "renk paleti üretici"              # uygulama üret + kur
installed                                # kurulan fabrika uygulamaları
curl https://api.open-meteo.com/...      # ücretsiz API
ps && df && neofetch
\`\`\``,
  },
  {
    id: "sss",
    t: "SSS",
    md: `# Sık sorulan sorular

**Gerçekten işletim sistemi mi?**
Tarayıcı sürümü *arayüz ve mimari demosudur*; süreç tablosu, sanal disk, sandbox ve zeka daemon'u gerçekten çalışır.
ZIP içindeki kit ise **gerçek** bir Linux dağıtımı derler: aynı zeka katmanı \`babeld\` olarak Wayland oturumunda koşar.

**Ücretli bir şey kullanıyor mu?**
Masaüstü ve yerel mod bir ücretli servise ihtiyaç duymaz. İsteğe bağlı bulut sağlayıcıları ücretli olabilir.

**Verilerim nerede?**
Tarayıcı sürümünde \`localStorage\` (kendi makinen). Gerçek sistemde diskte. Hiçbir veri sunucuya gönderilmez —
zeka çağrıları dışında ağ trafiği yoktur.

**Kod çalıştırmak güvenli mi?**
Kod \`allow-scripts\` iframe'inde izole koşar; üst sayfanın DOM'una erişemez. 5 saniyelik zaman aşımı, ana iş parçacığını kilitleyen kodda garanti değildir.

**Kendi uygulamamı ekleyebilir miyim?**
\`forge "<istek>"\` → uygulama \`/apps\` dizinine kurulur ve dock'a düşer. Kaynağı Kod Stüdyosu'nda düzenleyip
tekrar çalıştırabilirsin.`,
  },
];

export function Docs({ win }: { win: WindowState }) {
  const [sec, setSec] = useState<string>(win.props?.tour ? "tanis" : SECTIONS[0].id);
  const { openApp } = useOS();
  const section = SECTIONS.find((s) => s.id === sec) ?? SECTIONS[0];
  const tour = Boolean(win.props?.tour);

  const next = (id: string) => {
    setSec(id);
    if (id === "test") openApp("verify");
    if (id === "iso") openApp("iso");
    if (id === "zeka") openApp("settings", { tab: "ai" });
  };

  return (
    <div className="flex h-full">
      <div className="hidden w-56 shrink-0 flex-col gap-1 border-r border-white/[0.07] bg-black/25 p-3 sm:flex">
        <div className="mb-2 text-[10px] uppercase tracking-widest text-white/30">el kitabı</div>
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            onClick={() => setSec(s.id)}
            className={`rounded-lg px-2.5 py-2 text-left text-[12.5px] transition ${sec === s.id ? "bg-violet-500/25 text-white" : "text-white/55 hover:bg-white/[0.07]"}`}
          >
            {s.t}
          </button>
        ))}
        <div className="mt-auto rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-[11px] text-white/40">
          <div className="mb-1 text-white/60">hızlı geçiş</div>
          <button onClick={() => next("test")} className="block w-full text-left hover:text-white/80">→ Test Merkezi</button>
          <button onClick={() => next("iso")} className="block w-full text-left hover:text-white/80">→ ISO Stüdyosu</button>
          <button onClick={() => next("zeka")} className="block w-full text-left hover:text-white/80">→ Sağlayıcı ayarları</button>
        </div>
      </div>
      <div className="min-w-0 flex-1 overflow-y-auto px-6 py-5">
        {tour && (
          <div className="mb-5 rounded-xl border border-violet-400/30 bg-violet-500/10 p-3.5">
            <div className="mb-1 text-[13px] font-semibold text-white/90">🜁 Rehberli tur başlatıldı</div>
            <div className="text-[12px] leading-relaxed text-white/55">
              Aşağıdan sırayla ilerle: önce <b>Ücretsiz zeka</b> bölümünde sağlayıcıyı bağla, sonra <b>Doğrulama</b> bölümünde
              her bileşenin gerçekten çalıştığını test et. Sağdaki hızlı geçiş bağlantıları ilgili uygulamayı doğrudan açar.
            </div>
          </div>
        )}
        <Markdown text={section.md} />
        <div className="mt-8 flex justify-between border-t border-white/[0.08] pt-4 text-[11.5px] text-white/35">
          <span>BabelOS 0.9.2 — Nebula · MIT</span>
          <span>{SECTIONS.findIndex((s) => s.id === sec) + 1} / {SECTIONS.length}</span>
        </div>
      </div>
    </div>
  );
}
