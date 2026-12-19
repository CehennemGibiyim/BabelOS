<p align="center">
  <img src="src/assets/apps/babel.webp" width="90" alt="BabelOS" />
</p>

<h1 align="center">BabelOS</h1>

<p align="center">
  <b>Tarayıcıda çalışan, çok dilli ve açık kaynaklı yapay zeka masaüstü.</b>
</p>

<p align="center">
  <img alt="License" src="https://img.shields.io/badge/license-MIT-00e5c0?style=flat-square" />
  <img alt="Languages" src="https://img.shields.io/badge/languages-70%2B-ffb454?style=flat-square" />
  <img alt="AI providers" src="https://img.shields.io/badge/AI-ollama%20%C2%B7%20puter%20%C2%B7%20groq%20%C2%B7%20nucleus-7c5cff?style=flat-square" />
  <img alt="Build" src="https://img.shields.io/badge/build-single--file%20HTML-success?style=flat-square" />
</p>

![BabelOS masaüstünün animasyonlu WebP önizlemesi: hareketli amblem, uygulamaya özgü simgeler ve kuantum temalı duvar kâğıdı](docs/babelos-desktop.webp)

## İndirme ve sürümler

| Ne | Nereden alınır |
| --- | --- |
| **Web demosu** (her `main` push'unda otomatik güncellenir) | <https://cehennemgibiyim.github.io/BabelOS/> — tarayıcı sekmesinde gerçek BabelOS logosu (`favicon.ico`), telefonda **Ana ekrana ekle** ile gerçek ikon (PWA `manifest.webmanifest`: 192/512 px, iOS `apple-touch-icon` 180 px), paylaşım önizlemesi `og.png` |
| **ISO** (canlı ortam, `*.iso`) | [Releases](https://github.com/CehennemGibiyim/BabelOS/releases) — sürüm altındaki `*.iso` + `SHA256SUMS`. Alternatif: Actions → **ISO build + boot smoke** → ilgili run → **Artifacts** → `babelos-iso` (artifact'lar 3 gün saklanır) |
| **Windows kurulumu** (`*.exe`) | Releases → ilgili sürümdeki `*.exe`. Alternatif: Actions → **Experimental desktop packages** → Artifacts → `babelos-experimental-Windows` (7 gün) |
| **Linux paketi** (`*.deb`) | Releases → ilgili sürümdeki `*.deb`. Alternatif: Artifacts → `babelos-experimental-Linux` (7 gün) |

**Sürümleme:** sürümler `vX.Y.Z` git etiketiyle yayınlanır. Etiket push edilince `release.yml` ISO + `.deb` + `.exe` derler, `SHA256SUMS` üretir ve **tek bir GitHub Release**'e yükler. Etiket her zaman `package.json` `version` ile eşleşmek zorundadır (`v0.11.0` ↔ `0.11.0`) — uyuşmazlıkta workflow durur. Elle yayınlamak için **Release (ISO + masaüstü paketleri** workflow'unu `workflow_dispatch` ile çalıştırıp etiketi yazabilirsin.

**Parçalı ISO:** GitHub release başına dosya limiti **2 GB**; BabelOS ISO'su bunu aştığı için `*.iso.part00`, `*.iso.part01`, … parçaları olarak yüklenir. Birleştirme:

```bash
cat babelos-*.iso.part* > babelos.iso          # parçalar sırayla (part00 → part01 → …)
sha256sum -c <(grep '\.iso$' SHA256SUMS)       # orijinal ISO özetiyle doğrula
```

`.deb` ve `.exe` doğrudan tek dosyadır; `SHA256SUMS` hem parçaların hem de birleştirilmiş ISO'nun özetlerini içerir.

**Canlı ortam ve kurulum:** ISO **hem BIOS hem UEFI** ile açılır (`bootmodes`: `bios.syslinux` + `uefi.systemd-boot`). CI her ISO'da üç doğrulama koşar: BIOS serial boot smoke, **UEFI install smoke** (OVMF ile canlı açılış → izole VM'de `babel-install` → kurulan diski EFI ile yeniden boot → login, `.github/scripts/install-smoke.py`) ve her PR'de kit testleri. `babel-install` **güvenlik kapağıyla** gelir: `BABELOS_ALLOW_INSTALL=1` olmadan çalışmaz; root ister, tam blok disk aygıtını doğrular, bağlı bölümü reddeder ve diski silmeden önce hedef yolun aynen `BABELOS_CONFIRM_DISK` ile tekrar verilmesini zorunlu kılar. CI'ın izole VM smoke'u bu onayı `/dev/vda` için açıkça sağlar (asgari paket modu `BABELOS_MINIMAL=1`). Gerçek diske yazmadan önce ISO'yu kendi VM'inde dene: `make qemu`. Bu hâlâ deneysel kurucudur; gerçek disklerde yedek almadan kullanmayın.

**ISO boyutu:** CI her derlemede boyutu `::notice` olarak raporlar. `ollama-cuda` bilerek paket listesinde **değildir** — canlı ISO'da NVIDIA sürücüsü kurulu olmadığından CUDA zaten yüklenemez, GB'lerce ölü ağırlıktır; CPU-only `ollama` yeterlidir (kurulum betiği de yalnız `ollama` kurar). Buna rağmen ISO ~5 GB civarıysa parçalı release akışı (yukarıda) devrededir.

## Omni-AI OS statik prototipi

Ayrı, vanilla HTML/CSS/JavaScript prototipi: [`public/omni-ai-os/`](public/omni-ai-os/) · [GitHub Pages demosu](https://cehennemgibiyim.github.io/BabelOS/omni-ai-os/). GitHub Pages'e doğrudan yayınlanabilir; uygulama mağazası, yerel kural tabanlı asistan ve hareketli ikonlar web sandbox'ında açıkça simüle edilir. Gerçek Linux entegrasyon planı: [`docs/OMNI-AI-OS-INTEGRATION.md`](docs/OMNI-AI-OS-INTEGRATION.md). Bu ek prototip mevcut BabelOS masaüstü/ISO/Electron özelliklerini değiştirmez veya kaldırmaz.

## Canlı masaüstü

Web demosu doğrudan **Kuantum Ötesi** sahnesiyle açılır. Merkeze tıklayarak veya dokunarak bir enerji dalgası gönder. **Görünüm** menüsünde kristal işlemcili **Hiperküp** ve BabelOS logosunu taşıyan detaylı reaktör, yıldız gözlemevi ve geçit temalı **Horizon, Constellation, Gateway 2027** sahnelerini seçebilir, hızı 0,5x ile 2x arasında değiştirebilir, masaüstü simgelerini ve saati gizleyebilirsin.

- Sağ alttaki düğmeler hareketi duraklatır, canlı sahneyi değiştirir ve tam ekran görünümünü açar. Tam ekrandan çıkmak için `Esc` kullan.
- Masaüstü makine uğultusu kaldırılmıştır; video ve uygulama sesleri bundan etkilenmez.
- Hareketi azaltma tercihi açıkken başlangıç karesi sabit kalır. Oynat düğmesiyle animasyonu başlatabilirsin.
- `src/ui/machine.ts`, `src/ui/brandScenes.ts` ve `src/ui/Wallpaper.tsx` hareketi tarayıcının Canvas 2D yüzeyinde üretir. Görsel bir bilimkurgu tasarımıdır; gerçek kuantum hesaplama yapmaz. Masaüstü için API anahtarı, bulut hizmeti veya video akışı gerekmez.

### Gezegen İşlemcisi koleksiyonu

**Aether Dünya Çekirdeği**, **Nexus Dünya Ağı** ve **Singularity Gezegen İşlemcisi**, mevcut makine tasarımından esinlenen bilimkurgu sahneleridir. Gezegen katmanı, yörüngesel taramalar ve veri parçacıkları Canvas ile hareket eder; gerçek BabelOS logosu gezegeni kapatmadan eklenir. Bu görseller gerçek bir gezegen işlemesi veya kuantum bilgisayar simülasyonu değildir. Görünüm menüsünden seçilebilir, hız ve duraklatma ayarlarıyla kontrol edilir.

### Babel motor koleksiyonu

**Infinity**, **Prism** ve **Pulse** sahneleri, orijinal makine masaüstünün detaylı reaktör tasarımından esinlenir. Gerçek BabelOS logosu üzerine yerleştirilir; mekanik halkalar ve ışıklar mevcut Canvas motorunda hareket eder. Kaynak görseller yapay zekâ ile üretilmiştir ve bir video akışı gerektirmez.

## Babel Core

Üst çubuktaki **TR** menüsünde 70'ten fazla dil listelenir. Tam açılış ve dil seçim ekranı için **Güç > Yeniden başlat** seçeneğini kullan veya sayfa adresinin sonuna `#boot` ekleyip sayfayı yenile.

- **27 yerleşik paket** (çevrimdışı çekirdek): Türkçe, English, Deutsch, Français, Español, Português, Italiano, Русский, العربية, 中文, 日本語, Nederlands, Polski, Čeština, Svenska, Українська, Magyar, Română, Български, Ελληνικά, Suomi, Bahasa Indonesia, Tiếng Việt, ไทย, 한국어, עברית, فارسی
- **Dil → klavye düzeni otomatik eşleme:** arayüz dili değişince ayarlardaki XKB düzeni de haritadan güncellenir (`tr → tr`, `en → us`, `he → il`, `fa → ir` …). Ayarlar → Kullanıcı'dan elle değiştirilebilir; ISO kurulumu düzeni Hyprland'e yazar (tarayıcı demosunu etkilemez).
- **Mobil/dokunmatik düzen:** dikey/yatay kırılımlar, safe-area dock, ≥44px hedefler; `overscroll-behavior: none` (pull-to-refresh kapalı), çift dokunma yakınlaştırması kapalı ve dokunmatik cihazda iOS odak zoom'u önlenir — `e2e/mobile.spec.ts` ile kilitli.
- **Ses modu (tam konuşma):** Assistant'daki 🗣 konuşma butonu Web Speech API ile duyulanı **komut olarak otomatik gönderir**, yanıtı **seslendirir** ve dinlemeyi sürdürür (üç sessiz turda bırakır); 🎙 ayrı dikte olarak kalır. Tarayıcı mikrofon izni ve tanıma desteği gerektirir.
- **babeld v1 (ISO daemon):** WebSocket akış (`/v1/stream`), salt-okunur araç çağrısı (`list_dir` / `read_file` — `--root` hapsi) ve `@dosya` bağlamı; stdlib Python, sağlayıcı sırası ollama → openai-uyumlu → nucleus.
- **Çekirdek + AI tamamlama:** her yerleşik paket çevrimdışı çekirdek anahtarlar (açılış, oturum, menü, bildirim, güç menüsü…) içerir; eksik anahtarlar ilk seçimde yapay zeka ile tamamlanır ve önbelleğe alınır. Türkçe ve İngilizce tam pakettir ve tamamen çevrimdışıdır; ağ yoksa eksik kalanlar İngilizceye düşer.
- Diğer dillerde uygun bir modelle arayüz sözlüğünü çevirmeyi dener ve başarılı çevirileri yerel olarak saklar. Eksik anahtarlar için İngilizce kullanılır.
- RTL dillerde (Arapça, Farsça, İbranice…) arayüz yönü otomatik döner
- Kendi dilini eklemek 10 dakika: **[docs/LANGUAGES.md](docs/LANGUAGES.md)**
- **Uygulama içi metinler de çevrilidir (v0.10):** masaüstü, menü, ayarlar, mağaza, eklentiler, dosya yöneticisi, tarayıcı ve tüm uygulama görünümleri (Zeka, Kod, Terminal, Görev Yöneticisi, Hava Durumu, Yazar, Görüntü Stüdyosu, Uygulama Fabrikası, ISO Stüdyosu, El Kitabı, Test Merkezi) anahtar sözlüğü üzerinden çevrilir. Doğrulama: `tests/i18n.test.ts` ve Test Merkezi'ndeki **Çeviri bütünlüğü** testi (TR↔EN eşleşmesi, paket yetim/boş denetimi, kaynak taraması).
- **Dürüst sınırlar:** sistem katmanındaki betik izin metinleri, giriş/eklenti durum etiketleri, günlük (log) gövdeleri, katalog/manifest verisi (ad, açıklama, etiket), yapay zeka istem (prompt) metinleri, BIOS/marka satırları, varsayılan şablon/başlangıç içerikleri ve iki dilli bırakılmış küçük parçalar (ör. dil seçimindeki arama ipucu) Türkçedir — bunlar veri, onay akışı veya gösterilmeyen prompttur ve bu turda bilinçli olarak dışarıda bırakılmıştır. Hava durumu yer adları sağlayıcının `language=tr` parametresiyle Türkçe gelir.

## ⚡ 60 saniyede çalıştır

Node.js **26.15.0 veya üzeri 26.x LTS** gereklidir (`nvm install && nvm use`). CI, 26 serisinin güncel yama sürümünü kullanır.

```bash
git clone https://github.com/<kullanıcı>/babelos && cd babelos
npm install
npm run dev        # http://localhost:5173
```

Üretim çıktısı **tek bir dosyadır**. Yerel olarak açabilir veya GitHub Pages'e koyabilirsin:

```bash
npm run build      # dist/index.html (masaüstü görselleri, yazı tipleri ve simgeler dahil)
```

## 🖥 İçinde gerçekten çalışanlar

| Bileşen | Ne kanıtlar |
| --- | --- |
| **Pencere yöneticisi** | sürükle, 8 tutamaçla boyutlandır, z-sıralama, güç menüsü |
| **Süreç tablosu** | pid ataması, pencere↔süreç bağı, sonlandırma |
| **babel-vfs** | kalıcı sanal disk: yaz/oku/sil, JSON yedekleme |
| **Sandbox** | kullanıcı kodu izole iframe'de *gerçekten* koşar, `console` akar |
| **Terminal** | 40+ komut + doğal dil yönlendirme (`mkdir`, `run x.js`, `forge`, `ps`…) |
| **Uygulama Fabrikası** | tek cümle → `/apps`'e kurulan, dock'a düşen çalışan uygulama; sonucu `.bapp` olarak indirme |
| **Uygulama kurma** | Ayarlar → uygulamalar: `.bapp` paketi seç, kur, masaüstü kısayolu edin |
| **Eklentiler** | `.bext` tarayıcı eklentisi kur: CSS kural eklentileri her yerde, betik eklentileri yerel kabukta |
| **Mağaza** | İmzalı eklenti kataloğu (`.bcatalog`): incele, tek tıkla kur, kaynağı doğrula |
| **Ağ servisleri + güvenlik duvarı** | ISO'da smbd (445/tcp) + sshd (22/tcp) + nftables (INPUT drop); her ISO derlemesinde port smoke `PORTSMOKE-OK` ile doğrulanır |
| **Mağaza kaynakları + proxy** | Microsoft Store / Google Play / Chrome Web Store canlı çerçeve + `/babelapi/store-proxy` (host whitelist, yalnız `<title>`) |
| **Babel Zeka** | akışlı sohbet, persona, sesli girdi/çıktı (tarayıcı STT/TTS) |
| **Test Merkezi** | 10 kontrol; canlı masaüstü testi tüm sahnelerin karelerini piksel düzeyinde karşılaştırır |
| **Kapanış stinger'ı** | animasyonlu amblem ile güvenli kapanış / yeniden başlatma |

## Deneysel yerel masaüstü

Babel Web'in siteleri BabelOS penceresinde gerçek bir web görünümü olarak açması için geliştirme amaçlı yerel kabuk eklenmektedir. GitHub Pages bu yerel özelliği çalıştıramaz. Kaynaktan çalıştırmak için Node.js 26 ve grafik masaüstü olan Windows, macOS veya Linux ortamında:

```bash
npm ci
npx install-electron --no
npm run desktop
```

Bu deneysel kabuk gerçek işletim sistemi değildir. Uygulama içi web görünümü ayrı, Node erişimi kapalı ve sandbox'lıdır; bu ilk sürümde site izinleri ve açılır pencereler kapalıdır; indirmelerde kaydetme konumu sorulur, dosyalar otomatik çalıştırılmaz. Bazı oturum açma, medya/DRM veya siteler çalışmayabilir; yerel görünümde geri/ileri ve adres eşitleme vardır; web demosunda adres çubuğu gömülü bağlantılarla eşitlenmez. Elektron kendi Chromium ve Node çalışma zamanlarını içerir; proje geliştirme araçları Node 26 kullanır. Bu prototipte bağımsız güvenlik denetimi, gerçek cihazlarda ve gerçek Google/YouTube ile doğrulama henüz yapılmamıştır. Web demo verileri ile yerel uygulama verileri ayrı olabilir; önceden yedek alın.

### BabelOS uygulama paketleri (`.bapp`)

Bu, Windows'taki "indir → çalıştır → kur" akışının BabelOS içindeki karşılığıdır ve tarayıcı sürümünde de çalışır:

1. **Ayarlar → uygulamalar → Paket dosyası seç ve kur** ile bir `.bapp` dosyası seç. Dosyalar uygulamasında `.bapp` dosyasına çift tıklamak da kurar. **Hazır içerik için ayrıca "Hazır uygulamalar" paneli var**: Yapılacaklar, Odak Sayacı, Hesap Makinesi, Çizim Tahtası ve Not Defteri tek tıkla kurulur — AI gerekmez, sandbox CSP ile çalışır ve masaüstüne kısayol bırakır.
2. Paket doğrulanır (biçim, sürüm, boyut ≤ 512 KB, harici betik/iframe yasağı), uygulama `/apps/<id>.html` olarak diske yazılır ve uygulama listesine eklenir.
3. Simge **masaüstüne kısayol** olarak düşer; çift tıklayınca sandbox iframe içinde çalışır. Ayarlar'dan kısayol kapatılabilir, uygulama kaldırılabilir.
4. **Uygulama Fabrikası**'nda üretilen uygulamayı `.bapp indir` ile — ya da **Ayarlar → Uygulamalar → Paylaş** ile — paketleyip başka bir BabelOS kopyasında kurabilirsin (imza gerekmez).

Paket biçimi (JSON):

```json
{ "format": "babelos.app", "version": 1, "id": "not-defteri", "name": "Not Defteri",
  "icon": "📝", "desc": "kısa açıklama", "html": "<!doctype html>…", "shortcut": true,
  "provider": "kim üretti" }
```

Kurulan uygulamalar **yalnızca kendi HTML'ini** çalıştırır: harici `<script src>`, `<iframe>`, `<object>`, `<embed>`, `<base>` ve harici stil reddedilir. **Lansman yolu da aynı sıkı politikayla korunur**: uygulamanın HTML'ine CSP enjekte edilir (`connect-src 'none'`, yalnız inline betik, `unsafe-eval` yok) — fabrika çıktıları da bu kurala uyar. Bu, gerçek Windows `.exe` dosyalarını çalıştırmak değildir; paketler BabelOS'un kendi sandbox biçimidir. **Ana web kabuğunun da kendi CSP'si vardır** (`index.html` meta): `object-src/base-uri/form-action 'none'`, `frame-ancestors` bilinçli yok (meta'da etkisiz), script yalnız kendi + `js.puter.com` + **`'unsafe-eval'`** (Kod Stüdyosu runner'ı srcdoc'ta `(0,eval)` kullanır — `sandbox.ts`; uygulama iframe'leri `withAppCSP` ile eval'siz kalır, intersection ikisini de kısıtlar). `connect-src` Ollama/puter/Groq köprüleri için geniş. Eşzamanlı yazmada iki sekme çakışması **çift-check + conflict** ile reddedilir (`createDiskSession`, `tests/fs.test.ts`) — localStorage atomik CAS sunmaz, bu ölçülmüş sınırdır. **İmzalı kurulum zinciri vardır** (yayıncı imzası, güvenilen anahtarlar, iptal listesi — Ayarlar → Uygulamalar'dan imzalayabilirsin); uzak mağaza/keşif yoktur, paketler dosya paylaşımıyla gelir. İmzasız paketler sandbox'ta koşar ama yayıncı güvencesi taşımaz — güvendiğin kaynaklardan kur. Paketler tarayıcıda kurulduğu için yalnızca bu tarayıcı profilinde geçerlidir.

### Tarayıcı eklentileri (`.bext`)

**Eklentiler** uygulaması Windows/Chrome eklenti mağazası akışını taklit eder: bir `.bext` dosyası seç, kur, aç/kapat, kaldır. İki tür vardır:

| Tür | Ne yapar | Nerede çalışır | Risk |
| --- | --- | --- | --- |
| `rules` | Eşleşen sitelerde CSS enjekte eder, öğe gizler. Ağ erişimi yoktur. | Web demosu ve masaüstü | Düşük: yalnızca `<style>` ekler |
| `script` | Sayfada kullanıcı betiği çalıştırır. | Yalnızca deneysel masaüstü kabuğu, **açık izinle** | Yüksek: sayfanın tamamına erişir |

```json
{ "format": "babelos.extension", "version": 1, "id": "temiz-oku", "name": "Temiz Oku",
  "icon": "📖", "desc": "reklam ve çerez afişlerini gizler", "kind": "rules",
  "rules": [{ "id": "ana", "label": "Ana kural",
    "urls": [{ "type": "domain", "value": "example.com" }],
    "hide": ["aside", ".cookie-banner"], "css": "article { max-width: 72ch; }" }] }
```

- Adres filtreleri: `domain` (alt alan adlarıyla), `host` (tam eşleşme), `contains` (adres içinde geçen metin). Yalnızca `http`/`https` eşleşir.
- Kural CSS'i `@import`, `expression(`, `</style` içeremez; gizleme seçicileri `{ } < >` içeremez. Paket başına en fazla 12 kural, 128 KB.
- Masaüstü kabuğunda her kural eklentisi ayrı bir preload betiği olarak yalnızca `http/https` konuk sayfalarına bağlanır; BabelOS kabuğuna veya `file://` içeriğine girmez. Betik eklentileri `userData/babelos-extensions` altında saklanır ve eklenti yöneticisinden kaldırılınca silinir.
- **İptal masaüstünde de uygulanır.** İmzalı kurulumun parmak izi eklenti kaydıyla birlikte diske yazılır; iptal listesi `userData/babelos-policy/revoked-keys.json` dosyasında durur. Ana süreç açılışta bu dosyayı okur ve iptal edilmiş eklentileri **hiç yüklemez** — iptal ile açılış arasında yarış penceresi yoktur. Kullanıcının kapattığı eklentiler de kalıcıdır; yeniden başlatmada geri açılmaz. Betik eklentisi yalnızca izin verdiği `matches` adres kalıplarında çalışır (ör. `example.com` ve alt alanları); kalıpta olmayan hiçbir sayfada çalışmaz.
  Sınırlar: iptal anında **zaten açık** bir sayfada betik daha önce çalışmıştır; o sayfadaki etkisi yeniden yüklenene kadar sürer (kural CSS'i ise iptalde açık sayfadan hemen kaldırılır). İptal dosyası bu cihaza özeldir; başka cihaza elle taşınır.
- **İmza ve iptal aynı zinciri kullanır.** `.bext` dosyaları da `.bapp` gibi imzalanabilir: Eklentiler'de **🔏 İmzala** (yayıncı anahtarı gerekir). Kurulumda:
  - geçersiz imza → reddedilir,
  - iptal edilmiş anahtar → reddedilir (imza geçerli olsa bile),
  - güvenilmeyen yayıncı → onay istenir,
  - imzasız → kurulur ve listede **"imzasız"** yazar.
  Doğrulama her zaman **ham JSON** üzerinde yapılır; normalleştirme (varsayılan alan ekleme) imzayı bozmaz/bozamaz çünkü sıra: ham metin → doğrula → normalize → kur.
- Eklentiler mağazasız ve bu tarayıcı profilinde geçerlidir. Web demosunda `script` eklentileri güvenlik gerekçesiyle **reddedilir** — kurulum başarısız olur, yanlış güven verilmez.

### Yayıncı imzası ve güven zinciri

Paketler **ECDSA P-256 / SHA-256** ile imzalanabilir. Neden Ed25519 değil: WebCrypto'da P-256 tüm büyük tarayıcılarda tutarlı destekli.

- **Ayarlar → uygulamalar → Yayıncı imzası ve güven**: bir yayıncı adı gir, "Anahtar oluştur". Özel anahtar yalnızca bu tarayıcıda (`localStorage`) durur; "Açık anahtarı indir" yalnızca açık anahtarı içeren bir `.bkey` dosyası üretir.
- Kurulu bir uygulamada **`.bapp imzala`** → imzalı paket indirilir. İmza, paketin `signature` alanı **hariç** kanonik JSON'u üzerinden hesaplanır; bu yüzden kurulumda içerik yeniden yazılmaz.
- Başka cihazda **`.bkey`** dosyasını "Güvenilen yayıncı ekle" ile içe aktar. O yayıncının imzalı paketleri **güvenilir** olarak kurulur (onay istemez).
- İmza geçerli ama yayıncı güvenilmiyorsa kurulum yayıncı adı/anahtar parmak izi gösterilerek **onay** ister. İmza geçersizse (içerik değişmişse) kurulum **reddedilir** ve hiçbir şey yazılmaz.
- İmzasız paketler eskisi gibi kurulabilir; listede imza durumu açıkça yazar.

Sınırlar: anahtar donanımda korunmaz; imza yalnızca "bu içerik bu anahtarın sahibinden geldi" der, yayıncının niyetini kanıtlamaz.

#### Anahtar iptali (revocation)

Ayarlar → uygulamalar → **İptal edilen anahtarlar**:

- Güvenilen bir yayıncıyı **İptal et** → o anahtarın imzası teknik olarak geçerli olsa bile **kurulum reddedilir** (`revoked`). İptal, güvenden önce gelir; iptal edilen anahtar güven listesinden de otomatik düşer.
- **Kendi anahtarımı iptal et** → anahtar bu cihazda unutulur ve iptal kaydı kalır.
- **İmzalı iptal listesi indir (.brev)** → iptal bildirimi kendi anahtarınla imzalanır. Başka cihazda **İptal listesi içe aktar** ile uygulanır; imza doğrulanırsa kaynak raporda belirtilir, doğrulanamazsa yalnızca kullanıcı onayıyla uygulanır (asla "güvenilir" sayılmaz).
- **İptali geri al** yalnızca iptal kaydını siler; anahtar kendiliğinden yeniden güvenilir olmaz.

Sınır: iptal listesi merkezi değildir; cihazlar arasında ancak `.brev` dosyasını elle aktararak yayılır.

### Eklenti mağazası (`.bcatalog`)

**Mağaza** uygulaması çevrimiçi bir sunucu değildir: bir katalog dosyası yükler veya ağ olmadan çalışan yerleşik örneği açar.

```json
{ "format": "babelos.catalog", "version": 1, "name": "Mağazam", "publisher": "BabelOS",
  "entries": [{ "id": "temiz-oku", "tags": ["okuma"], "blurb": "kısa tanıtım",
    "manifest": { "format": "babelos.extension", "version": 1, "id": "temiz-oku", "name": "Temiz Oku",
      "kind": "rules", "rules": [ … ], "signature": { … } } }] }
```

- **Katalog imzası üst düzeydedir.** Bir kaydın manifestindeki `signature` o eklentiyi imzalar, kataloğu **imzalamaz**; bu ayrım testle korunuyor.
- Üst düzey imza **geçersizse katalog bütünüyle reddedilir** ve kayıtları hiç gösterilmez. İmza iptal edilmiş anahtara aitse o da reddedilir.
- İmzasız katalog kabul edilir; her kayıt **kendi imzası, güven durumu ve iptal kaydı** ile ayrıca değerlendirilir (satırda etiket görünür: güvenilir / imzalı-güvenilmiyor / imza geçersiz / iptal).
- **Kur** düğmesi, elle seçilen dosyayla **aynı** doğrulama kapısından geçer: geçersiz veya iptal edilmiş imza reddedilir; güvenilmeyen yayıncı için onay istenir.
- **Sürüm ve güncelleme**: manifestlere isteğe bağlı `packageVersion` alanı (X.Y.Z) eklenebilir — `version` alanı paketin **biçim** sürümüdür. Mağaza, kurulu kaydın sürümünden **yeni** bir katalog sürümü görürse düğme **Güncelle** olur; eski sürüm sunulursa geri yükseltme önerilmez. Güncelleme de aynı imza/güven/iptal kapısından geçer ve güncellemede etkinlik durumu, kural tercihleri (açıkça seçilmiş olanlar) ve ilk kurulum tarihi korunur; içerik ile `packageVersion` yenilenir. Güncelleme arka planda kendiliğinden yapılmaz: mağazayı açıp katalogu yeniden getirmek gerekir. Sürüm karşılaştırması sayısal X.Y.Z şeklindedir; `packageVersion` imzalı içeriğin parçasıdır. `.bapp` uygulamaları mağazada satılmadığı için onlarda güncelleme akışı yoktur.
- Mağaza kaydın adını hata mesajlarına sızdırmaz; reddedilen bir katalogdan geriye kayıt kalmaz (liste temizlenir).
- **Adresten getirme**: yalnızca **HTTPS** (443), kimlik bilgisi yok, yönlendirme takip edilmez, `credentials: omit`. 1 MB sınırı ve tüm doğrulamalar ağdan gelen içerik için de aynen uygulanır.
- **Betik eklentileri**: mağazadan kurulurken de elle `.bext` seçerken de **aynı izin metni** gösterilir; onay olmadan hiçbir şey yüklenmez (web demosunda betik eklentisi yine kurulmaz).
- **İptal sonradan da geçerlidir**: imzalı kurulumlar yayıncı anahtarının parmak izini saklar. Bir anahtar iptal edildiğinde o anahtarla imzalanmış **kurulu eklentiler kurallarını uygulamayı bırakır** ve `.bapp` uygulamaları açılmaz; kayıtlar listede nedeni ile kalır, yeniden kurulum reddedilir. İmzasız eklenti/uygulamalar etkilenmez. Parmak izi saklanmamış eski imzalı kurulumlar güvenli taraf için çalışmaz (kaldırıp yeniden kur).
- **Önbellek**: yalnızca **imza doğrulamasından geçen** metin saklanır. Ağ hatasında son doğrulanmış katalog "önbellek" etiketiyle gösterilir; her açılışta **yeniden doğrulanır**, böylece sonradan iptal edilen anahtar eski katalogla geri gelemez. Önbellek kullanıcı tarafından temizlenebilir.

### Evrensel çalıştırıcı (tek "Yönlendir ve kur")

Mağazadaki **Evrensel çalıştırıcı** paneli bir dosyanın **uzantısına ve ilk baytlarına** bakar, biçimini bulur ve tek düğmeyle doğru yere yönlendirir (`src/os/runtime.ts`):

| Sihirli bayt / uzantı | Biçim | Yönlendirme |
| --- | --- | --- |
| `.bapp` ya da `"babelos.app"` | BabelOS paketi | **Doğrudan imzalı kurulum zinciri** (imza → güven → iptal kapıları) |
| `MZ` / OLE | Windows PE, MSI | Wine planı: `wine "…"`, `wine msiexec /i "…"` |
| `PK` + `AndroidManifest.xml` / `.apk` | Android APK | `waydroid install "…"` |
| `ar` + `debian` / RPM sihri | deb, rpm | `debtap` → `sudo pacman -U` |
| ELF / `.AppImage` | Linux ikili | `chmod +x` → `./…` |
| `[Flatpak Ref]` | flatpakref | `flatpak install --user "…"` |

**Dürüst sınırlar:** plan tarayıcıda **uygulanmaz** — Wine/Waydroid/flatpak hedef sistemde kurulu olmalıdır ve kurulumları CI'da doğrulanmaz (yalnız algılama + plan `tests/runtime.test.ts` ile test edilir). **iOS `.ipa` ve macOS (Mach-O) uygulamaları desteklenmez**: Apple imza/donanım kısıtları nedeniyle açık platformda çalıştırılamaz — panel gerekçeyi gösterir. Bilinmeyen arşivler de reddedilir.

### Hazır içerik (tek tıkla kurulum)

Sıfırdan kurulumda boş listeler yerine, iki panel hazır paketler sunar — kullanıcı isterse kurar, ilk açılışta **otomatik kurulum yoktur**:

- **Ayarlar → Uygulamalar → Hazır uygulamalar**: Yapılacaklar ☑, Odak Sayacı ⏱, Hesap Makinesi 🧮, Çizim Tahtası 🎨, Not Defteri 📝. Bunlar Uygulama Fabrikası'nın AI gerektirmeyen şablonlarıdır (`src/os/forge.ts` → `READY_APPS`): tek tıkla kurulur, `/apps/<id>.html` sanal diske yazılır, masaüstüne kısayol düşer ve sandbox CSP içinde çalışır. Kurulan kart "Kurulu" durumuna geçer; tekrar kurulum yerine günceller.
- **Eklentiler → Hazır eklentiler**: Temiz Oku 📖, Koyu Mod 🌙, Video Odak ▶ (kural eklentileri — yalnız CSS, ağ erişimi yok) ve Zamanlayıcı ⏱ (betik — yalnız yerel masaüstü kabuğunda çalışır, web demosunda okunabilir reddedilir). Aynı paketler Eklentiler uygulamasının boş durum butonlarından da kurulur.

Bu paneller mevcut e2e testlerine dokunmaz: hazır kurulum kullanıcı etkileşimiyle tetiklenir, ilk açılışta `localStorage` temiz kalır.

### Deneysel kurulum paketi oluşturma

Node.js 26 ile bağımlılıkları yukarıdaki gibi yükledikten sonra Windows üzerinde `npm run package:windows`, Debian/Ubuntu üzerinde `npm run package:linux` çalıştırın. Çıktılar `release/` klasöründedir. Windows kurucusu kullanıcı hesabına kurulum ve Windows masaüstü/Başlat menüsü kısayolu için yapılandırılmıştır; bu, BabelOS içindeki uygulama kısayolları değildir. Linux paketi `.deb` biçimindedir. macOS paketi henüz hazırlanmamıştır.

GitHub Actions deneysel paketleri geçici iş çıktısı (artifact) olarak oluşturur; bunlar resmi sürüm değildir, imzalı değildir ve otomatik güncelleme içermez. İşletim sistemi güvenlik uyarısı gösterebilir. Gerçek cihazda kurulum/kaldırma doğrulaması yapılmadan güvenilir üretim paketi olarak kullanılmamalıdır. Paketleme araçları yalnızca geliştirme bağımlılığıdır; güvenlik taramasında bildirilen bağımlılık uyarılarını takip edin. Windows `.exe`/program kurma bu işlemle eklenmez; BabelOS içi uygulama kurulumu `.bapp`, tarayıcı eklentileri `.bext` paketleriyle yapılır. Chrome Web Store'dan doğrudan eklenti kurulumu desteklenmez.

## Babel Web ile adres açma

Babel Web'e HTTP veya HTTPS adresi yazıp **Git** ile gömülü görünümü deneyebilirsiniz. Pek çok site güvenlik politikası nedeniyle iframe içinde gösterilmeyi veya oturum açmayı engeller; statik GitHub Pages bu kısıtlamaları kaldıramaz. **Normal tarayıcıda aç** yazılan adresi doğrudan yeni sekmede açar. Gömülü sayfada takip edilen bağlantılar adres çubuğuyla eşitlenmeyebilir; tam bir tarayıcı uygulaması veya güvenilir gezinme geçmişi değildir. HTTP sayfaları HTTPS ortamında ayrıca engellenebilir.

Doğrudan bir YouTube video bağlantısı girildiğinde (video sahibinin izinlerine bağlı) gömülü oynatıcı açılır; YouTube ana sayfası ve tüm videoların çalışması garanti edilmez. Gerçek video oynatma ve reklam/oturum uyumu henüz doğrulanmadı.

İsteğe bağlı **Metni getir (adres üçüncü tarafa gider)**, son gidilen adresin tamamını r.jina.ai servisine gönderir. Özel, kimlik doğrulamalı veya gizli bağlantılarda kullanmayın; sonuç veya erişim garantisi yoktur. Normal tarayıcıda açma işlemi bu servisi kullanmaz.

## Sanal disk yedeği

**Ayarlar → depolama** bölümünden sanal diski JSON olarak yedekleyip geri yükleyebilirsiniz. Geri yükleme mevcut sanal diskin yerini alır; önce yedek alın. Bu yedeğe ayarlar ve ayrı saklanan fabrika uygulamaları dahil değildir. Tarayıcı verilerinin silinmesi veya kota sorunları veri kaybına yol açabileceğinden yedekleri tarayıcı dışında saklayın. Aynı diski başka bir sekme değiştirdiğinde eski sekmede kayıt engellenir; açık düzenlemelerinizi kopyalayıp o sekmeyi yenileyin. Bu denetim eşzamanlı yazmalar için atomik kilit değildir; mümkünse tek sekmede çalışın. Disk verisi okunamaz veya desteklenmeyen biçimdeyse kayıt korunur; geçici disk yazılmaz. Uyarıdan ham veriyi indirin ve yalnızca hazır bir yedeğiniz varsa Ayarlar → depolama üzerinden geri yükleyin; geri yükleme özgün verinin yerini alır.

## Yerel yapay zeka

Varsayılan **Otomatik (yerel)** mod, yapay zeka isteği geldiğinde önce Ollama'yı dener. Ollama yoksa sınırlı, kural tabanlı Nucleus çalışır. Yalnızca tarayıcıyı kullanmak için **Ayarlar > Yapay zeka > Nucleus** seçilebilir.

Puter ve OpenAI uyumlu servisler isteğe bağlıdır. Kullanıcı hesabına ücret yansıyabilir. Ücretsiz ve çevrimdışı kullanım için yerel seçeneklerde kal. Hava durumu ve web uygulamaları ayrıca internet bağlantısı kullanır.

Yerel kurulum, GitHub Pages kaynak izni ve sağlayıcı sınırları: **[Ücretsiz yapay zekâ ve web rehberi](docs/YAPAY-ZEKA-WEB.md)**. API anahtarları artık yalnızca sekme belleğinde tutulur; sayfa yenilenince tekrar girilmelidir.

## ISO taslağı

**ISO Stüdyosu** deneysel derleme ve kurulum betiklerini ZIP olarak sunar. Web demosu bu betikleri çalıştırmaz. Disk kurulum betiği veri silebilir; doğrulanmış bir kurulum paketi değildir. Gerçek diskte kullanma.

Kit bu depoda CI ile korunur: **her PR'da** `tests/kit.test.ts` (kabuk dosyaları `bash -n`, zorunlu profil dosyaları, paket listesi), **`workflow_dispatch` / main'de** `.github/workflows/iso.yml` — kit `buildkit.ts`'ten çıkarılır, archiso ile ISO derlenir ve CI **üç aşamada** doğrular: **BIOS serial boot smoke** (login prompt), **UEFI install smoke** (OVMF ile canlı açılış → izole VM'de `BABELOS_ALLOW_INSTALL=1` ile `babel-install` → kurulan diski EFI ile yeniden boot → login + port smoke; `.github/scripts/install-smoke.py`) ve ISO boyutu `::notice` olarak raporlanır. `babel-install` güvenlik kapağı (`BABELOS_ALLOW_INSTALL` yoksa `exit 1`) nedeniyle varsayılan olarak durur; açıkken root, tam bağlı olmayan blok disk ve `BABELOS_CONFIRM_DISK` ile eşleşen hedef onayı ister. Yalnız CI'ın izole VM'i bu kurulumu açar.

## Ağ, güvenlik duvarı ve mağaza proxy'si

Bu üç yetenek hem ISO'da hem web demosunda görünür (bkz. `docs/NET-SERVICES.md`, `docs/STORE-PROXY.md`):

- **Güvenlik duvarı (nftables):** ISO'da varsayılan `INPUT drop` politikası; yalnız loopback, mevcut bağlantılar, DNS/DHCP ve ICMPv6 serbest. SSH (`22/tcp`) ve SMB (`445/tcp`) yalnız bu iki porttan açıktır; `FORWARD drop`, `OUTPUT accept`. Her ISO derlemesinde kurulum smoke'u portları `ss` + `nft` ile doğrular (`PORTSMOKE-OK`). Web demosu: **Denetim Masası → Güvenlik** kartı politika özetini gösterir — tarayıcı sandbox'ı ham soket açamadığı için bu dürüst bir özet, canlı kural değildir.
- **Ağ servisleri:** ISO `openssh` + `samba` ile gelir; canlı ISO'da `babeld` oturumla, disk kurulumunda açılışta `systemctl enable` ile başlar (smbd `445/tcp`, sshd `22/tcp`).
- **Mağaza katalog proxy'si:** `/babelapi/store-proxy?url=…` yalnızca `https://` ve host whitelist'i kabul eder (SSRF yok), 8 sn / 200 KB limiti ve yalnızca `<title>` döner. Bu uç nokta `vite dev` / `vite preview` (web demosu) ve `babeld` (ISO) tarafından aynı semantikle sunulur; GitHub Pages'teki statik kopyada canlı başlık çekme yedeği **Ayna** modudur.
- **Chrome Web Store indirme zinciri:** `/babelapi/crx-fetch?id=…` (sabit Google şablonu, `[a-p]{32}` + 16 MB kapıları) → CrX2/CrX3 → `.bext` dönüşümü → imzalı kurulum zinciri. Mağaza → Chrome Web Store satırlarında **"İndir ve kur"**: CSS içerikleri kural (rules) modunda, yalnız JS varsa betik (script) modunda (web demosunda kurulmaz — dürüst sınır) kurulur; arka plan/popup/DNR gibi karşılığı olmayan alanlar log'a yazılır. Statik Pages'te uç nokta yok → dürüst hata. Ayrıntı: `docs/STORE-PROXY.md`.

## Wayland kabuğu (kiosk)

`shell/hyprland.conf` (kit `buildkit.ts`'ten üretilir; ISO airootfs'i ve `babel-install` aynı dosyayı kullanır) oturumu web kabuğunu **tam ekran kiosk** olarak başlatır:

- `exec-once`: babeld → ollama → waybar → `chromium --app=…/web-demo/index.html --start-fullscreen` (app modu + tam ekran; ilk çalıştırma balonları kapalı).
- Kısayollar: `Super+Enter` foot, `Super+E` web kabuğu (tam ekran), `Super+Space` wofi, `Super+F` tam ekran, `Super+M` oturumdan çıkış, `Super+Q` pencereyi kapat.

**Manuel doğrulama (CI dışı):** Arch tabanlı bir makinede TTY'den `Hyprland` ile oturum açın; web kabuğu, ekranı tam kaplayan Chromium app penceresi olarak görünmeli. Yüklü sistemde dosya `/home/babel/.config/hypr/hyprland.conf`'tadır.

**Dürüst sınır:** GitHub Actions runner'larında GPU/Wayland oturumu olmadığından **bu oturum CI'da doğrulanmaz**. Koruma: `tests/kit.test.ts` yapı testi (kiosk `--start-fullscreen` + autostart'lar) + `npm test` / `typecheck` / `build` + PR CI. QEMU boot smoke `login:` promptunu, install smoke ise canlı açılıştan kurulana kadar tüm zinciri (kurulum + port smoke + EFI yeniden boot) doğrular; GUI/Hyprland oturumu GPU'suz runner'da yine kapsam dışıdır.

## 🚀 GitHub Pages'e yayınlama

1. Depoyu push'la — `.github/workflows/pages.yml` otomatik çalışır
2. **Settings → Pages → Source: GitHub Actions**
3. `https://<kullanıcı>.github.io/<repo>/` hazır

Derleme göreli varlık yolları kullanır; proje kökünde ve GitHub Pages depo alt dizininde çalışacak şekilde yapılandırılmıştır.

## 🗺 Yol haritası

**[Çok platformlu ürün ve yerel AI stratejisi](docs/PLATFORM-VE-YEREL-AI-STRATEJISI.md)** · **[Karşılaştırma ve öncelik haritası](docs/KARSILASTIRMA-VE-PLAN.md)** · **[docs/ROADMAP.md](docs/ROADMAP.md)** — v0.10 (dünya turu: tam i18n, 25+ yerleşik dil, mobil) → v1.0 Nebula GA (ISO GA, mağaza, ses modu).

## 🤝 Katkı

En hızlı katkı: **kendi dilini yerleşik paket yap** (10 dakika, `docs/LANGUAGES.md`).
Hata ve fikir için Issue; büyük değişiklik için önce tartışma.

## Mimari

```
┌────────────────────────────────────────────────────────┐
│  Uygulamalar: Zeka · Terminal · Kod · Fabrika · Stüdyo  │
├────────────────────────────────────────────────────────┤
│  babel-core: dil motoru (yerleşik + AI ile öğrenme)     │
├────────────────────────────────────────────────────────┤
│  babel-shell: pencere yöneticisi · dock · spotlight     │
├────────────────────────────────────────────────────────┤
│  babeld: sağlayıcı yönlendirme · otomatik fallback      │
├────────────────────────────────────────────────────────┤
│  nucleus: çevrimdışı deterministik zeka                │
├────────────────────────────────────────────────────────┤
│  çekirdek: süreç tablosu · vfs · sandbox · zamanlayıcı  │
└────────────────────────────────────────────────────────┘
```

## Lisans

[MIT](LICENSE) — kopyala, değiştir, dağıt. Ücretli hiçbir servise bağımlılık yoktur.
