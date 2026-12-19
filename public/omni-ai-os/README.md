# Omni-AI OS — static web prototype

Ücretsiz, açık kaynaklı ve yerel-first masaüstü deneyinin BabelOS deposuna **eklenen** ayrı prototipidir. Mevcut BabelOS kabuğu, ISO, Electron paketi, build/test düzeni ve özellikleri değiştirmez; bu dizin bağımsız statik bir demodur.

## GitHub Pages

1. `public/omni-ai-os/` içindeki `index.html`, `style.css`, `app.js`, `icon-manifest.json` ve `app-catalog.json` dosyalarını repo köküne veya Pages'in yayınladığı klasöre birlikte kopyalayın.
2. Settings → Pages bölümünde branch/folder kaynağını açın. Build action gerekmez.
3. Klasör alt dizinde kalacaksa URL `/omni-ai-os/` olur. `app.js` JSON'u aynı dizine göre fetch eder; dosyaları yan yana tutun.
4. Lokal denemede statik HTTP server kullanın; `file://` bazı tarayıcılarda JSON fetch'i engeller. Hosting statik kalır; server-side kod gerekmez.

## Demo özellikleri

- Responsive, cam görünümlü masaüstü; Başlat menüsü, taskbar/sistem tepsisi, saat, hızlı kontroller, sağ tık menüsü.
- Pencereler sürüklenir, yeniden boyutlanır, küçültülür, büyütülür ve kapatılır.
- Dosya Gezgini dosya adlarını tarayıcı içinde listeler; dosyayı işletim sistemi gibi çalıştırmaz.
- Program mağazası, dosyadan tür algılama, görsel kurulum/kaldırma ve demo geri yükleme adımları. Bunların tümü simülasyondur.
- 24 uygulama kataloğu profili ve hover/focus'ta hareket eden ikonlar. Reduced-motion tercihi desteklenir.
- Kural tabanlı Türkçe demo asistanı; örneğin “Firefox yükle”, “oyun modunu aç”, “masaüstünü temizle”, “duvar kağıdı aurora”.
- Kurulan demo uygulama listesi, ikon sırası ve görünüm `localStorage`'da tutulur.
- Harici font, API, analytics, ücretli servis veya uzak AI çağrısı yoktur. CDN/Google Fonts kullanılmaz.

## Güvenlik ve dürüst sınırlar

Statik GitHub Pages demo gerçek OS kuramaz, root yetkisi alamaz, gerçek snapshot oluşturamaz, Flatpak/Wine/Waydroid/Ollama çalıştıramaz, host dosya sistemini serbestçe okuyamaz ve yerel AI'ya bağlanmaz. Yükleyici yalnız uzantıyı/ismi tanır; dosyayı okumaz veya çalıştırmaz. Kurulum düğmesi `localStorage`'a demo girdisi ekler. Arka plan ve sistem göstergeleri görsel simülasyondur. Web sürümü gerçek Windows 11, Linux veya macOS değildir.

## Gerçek Linux entegrasyon şablonu

Plan, izin modeli ve entegrasyon kapıları: [`../../docs/OMNI-AI-OS-INTEGRATION.md`](../../docs/OMNI-AI-OS-INTEGRATION.md). Bu demo hiçbir host komutu çağırmaz. Gerçek installer/daemon uygulaması ayrı güvenlik incelemesi, dar yetkili broker, kullanıcı onayı ve distro/cihaz testleri gerektirir.

## Dosyalar

- `index.html` — tek sayfa shell
- `style.css` — responsive tasarım/animasyon
- `app.js` — vanilla JS, localStorage ve demo davranışları
- `icon-manifest.json` — glyph/animasyon tanımları
- `app-catalog.json` — uygulama metadata ve Linux/Windows/Android profilleri

Lisans: ana depo lisansı ile aynı.
