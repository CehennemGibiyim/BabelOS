# BabelOS Yol Haritası

> Durum: **v0.9.2 — Nebula** (web kabuğu + ISO kiti + babel-core dil motoru)

## ✅ v0.9.x — Temel (şu an buradayız)
- [x] Pencere yöneticisi, dock, spotlight, sağ-tık menüsü, güç menüsü
- [x] Kalıcı sanal dosya sistemi (aether→**babel-vfs**)
- [x] Sandbox yürütücü (izole iframe, en iyi çabayla zaman aşımı; tam güvenlik garantisi değil)
- [x] Çok sağlayıcılı zeka: Ollama → Puter.js → OpenAI-uyumlu → Nucleus
- [x] Uygulama Fabrikası: tek cümle → kurulan çalışan uygulama
- [x] ISO derleme kiti: archiso profili, `babeld`, `babel-install`, CI
- [x] **babel-core**: 11 yerleşik dil + ~70 dili AI ile öğrenme ve önbellekleme
- [x] Açılış/kapanış animasyonlu amblem stinger'ları
- [x] Test Merkezi (gerçek doğrulama)
- [x] GitHub Pages CI iş akışı
- [x] ISO CI ve uçtan uca kurulum doğrulaması (kit deneysel) — **install-smoke**: OVMF/UEFI canlı boot → izole VM'de `babel-install` (minimal, `BABELOS_ALLOW_INSTALL=1` güvenlik kapağı) → kurulan diski EFI ile yeniden boot → login (`.github/scripts/install-smoke.py`, PR #60). Kurulum betiği iki gerçek bug ile birlikte düzeltildi: EFI boot entry dosyası hiç üretilmiyordu (`default babel` boştur) ve loader.conf ESP yerine root'a yazılıyordu; systemd-boot yalnız ESP'den okur → kernel/initrd ESP'ye kopyalanır. `pacstrap --noconfirm` eklendi

## 🔜 v0.10 — Dünya turu
- [x] Tüm uygulama içi metinlerin i18n'e taşınması (v0.10: uygulama görünümleri + kabuk metinleri; os/ çekirdek katmanı — izin/durum/log/veri — bilinçli olarak dışında, README'de belgelendi)
- [x] Yerleşik dil paketlerinin 25+'a çıkarılması (27 paket; çekirdek + AI tamamlama modeli — `docs/LANGUAGES.md`)
- [x] babel-core çeviri doğrulama testi (Test Merkezi'nde "Çeviri bütünlüğü" + `tests/i18n.test.ts`)
- [x] Klavye düzeni otomatik eşleme (dil → kb_layout) — `src/os/kbLayout.ts` haritası, Settings seçici, `buildKit(kbLayout)` ile Hyprland bağlantısı (PR #40)
- [x] Mobil/ dokunmatik düzen — mevcut safe-area/dvh/44px tabanına overscroll, çift dokunma ve iOS odak zoom önlemleri + e2e kilidi (PR #41)

## 🌍 v1.0 — Nebula GA
- [x] ISO GA: canlı ortam test matrisi — her PR kit doğrulaması (`tests/kit.test.ts`), `workflow_dispatch`/main archiso derlemesi + QEMU serial boot smoke (PR #47). **`babel-install` uçtan uca CI install-smoke ile doğrulanır (PR #60); güvenlik kapağı (`BABELOS_ALLOW_INSTALL=1`) gerçek disklerde kapalı kalır. UEFI açıldı: `bootmodes` BIOS + `uefi.systemd-boot`, install-smoke OVMF ile doğrular.**
- [x] babeld v1: WebSocket akış, araç çağrısı (tool calling), dosya bağlamı — `/v1/stream` (RFC6455 delta olayları), list_dir/read_file + `--root` hapsi, `files` bağlamı, `tests/babeld.test.ts` (PR #43)
- [x] Uygulama mağazası: fabrika çıktılarının paylaşılabilir JSON paketleri — `.bapp` (önceki turlar: kurulum/imza/iptal + e2e) + **Ayarlar → Paylaş** imzasız dışa aktarım (PR #44)
- [x] Ses modu: tam konuşarak kullanım (STT → komut → TTS) — Assistant 🗣 konuşma modu: duyulanı otomatik gönderim + yanıtın seslendirilmesi + otomatik yeniden dinleme (3 boş turda bırakma) (PR #46)
- [x] Wayland kabuk: gerçek hyprland oturumunda web kabuğu tam ekran — kiosk `--start-fullscreen` exec-once + `Super+E`, `tests/kit.test.ts` yapı testi + README; **CI'da Wayland oturumu doğrulanmaz (dürüst sınır)** (PR #54)
- [x] Güvenlik: sandbox CSP sıkılaştırması + imzalı uygulama paketleri — lansman yolu CSP (`withAppCSP`: `unsafe-eval` yok, `connect-src 'none'`, fabrika prompt kuralı) + imza/güven/iptal zinciri önceki turlarda (PR #45)
- [x] Evrensel çalıştırıcı: uzantı + sihirli bayt algılayıcı → tek "Yönlendir ve kur" düğmesi — Mağazada `.bapp` imzalı zincirden kurulur; PE/MSI→Wine, APK→Waydroid, deb/rpm→dönüştürme, ELF/AppImage→Linux, flatpakref→flatpak için hedef sistem komut planı; Mach-O/iPA **desteklenmez** (dürüst gerekçe). **Wine/Waydroid/flatpak kurulumu CI'da doğrulanmaz — yalnız tespit/plan unit-test edilir; iOS .ipa yapısal olarak desteklenmez** (PR #55)
- [x] Hazır içerik panelleri: tek tıkla kurulum — **Ayarlar → Uygulamalar → Hazır uygulamalar** (fabrika şablonları: Yapılacaklar, Odak Sayacı, Hesap Makinesi, Çizim Tahtası, Not Defteri — `forge.ts READY_APPS`, AI'sız, sandbox CSP içinde, masaüstü kısayolu) + **Eklentiler → Hazır eklentiler** (Temiz Oku, Koyu Mod, Video Odak, Zamanlayıcı — `extensionSamples`). Otomatik seed **yok**: ilk açılışta `localStorage` temiz, kurulum kullanıcıyla (mevcut e2e kilitleri korunur); e2e 47. testte hazır paneller doğrulanır (PR #56)
- [x] Sürümleme ve dağıtım: `vX.Y.Z` tag → otomatik GitHub Release — `release.yml` iso.yml + desktop-packages.yml'i `workflow_call` ile koşar, ISO + `.deb` + `.exe` + `SHA256SUMS` tek release'e yükler; etiket ↔ `package.json` sürüm eşleşmesi zorunlu (package.json `0.11.0`). README **İndirme ve sürümler** tablosu: web demosu (GitHub Pages) + ISO/paketlerin Artifacts yolları (3/7 gün) + Releases (PR #57)
- [x] Özgün SVG ikon seti: hazır uygulama/eklenti ikonları emoji'likten çıktı — `src/os/readyIcons.ts` içinde 9 özgün vektör ikon (her biri farklı renk/form/konsept), `Glyph` bileşeni data-URI ile emoji'yi ayırt eder, `AppIcon` masaüstü kısayollarında data-URI ikonu kullanır (PR #57)
- [x] Gerçek ikonlar her yüzeyde: **web** — `favicon.ico` (16/32/48) + `favicon-32.png`, **telefon kısayolu** — PWA `manifest.webmanifest` (192/512 px, maskable) + iOS `apple-touch-icon` (180 px), **paylaşım** — `og.png` 1200×630 + twitter/og meta, **Windows/Linux** — `build/icon.ico` (electron-builder `win.icon`) + `build/icon.png` (`linux.icon` + `BrowserWindow` pencere ikonu); kaynak logo `babel.webp`'den ImageMagick ile üretildi, `public/` build'de `dist/`'e kopyalanır (PR #59)

- [x] ISO boyut disiplini: `ollama-cuda` bilerek paket listesinden çıkarıldı (canlı ISO'da NVIDIA sürücüsü yok → CUDA ölü ağırlık, GB'ler); CI her derlemede ISO boyutunu `::notice` ile raporlar; >2GB için parçalı release akışı hazır (PR #61)

- [x] **Çoklu masaüstü**: `WindowState.workspace` + `settings.workspaces` (1–4, Ayarlar → Görünüm); **Ctrl+Alt+Ok** alanlar arası geçiş, **Ctrl+Alt+Shift+Ok** odaktaki pencereyi taşıma; pencere izolasyonu (gizli alan `display:none` + `inert` — state korunur), dock'ta tıklanır çalışma alanı göstergesi, geçişte hafif animasyon; `e2e/workspaces.spec.ts`
- [x] **Denetim Masası derinleştirme**: **Bluetooth** (Web Bluetooth destek + cihaz eşleştirme — tarayıcı onayı; ISO'da bluez hazır), **Donanım ve Ses** (ses aygıtı taraması `enumerateDevices` + izin dürüstlüğü; ISO PipeWire/ALSA + libinput), **Güvenlik** (ana CSP durumu, sandbox künyesi, imzalı eklenti/anahtar/iptal sayıları, yayıncı kimliği — `useExtensions`/`useTrust` verisi) — `e2e/controlPanel.spec.ts` yeni kategori testi
- [x] **Tema + OS geneli pano + dock önizlemesi**: `settings.theme` (dark/light/system) — `html[data-theme]` + `themes.css` aydınlık katmanı (kabuk: bar/dock/popup/pencere + utility çevirileri, kod blokları koyu kalır; `--pop-bg` değişkeni tüm popup'ları döner) + Settings/Denetim Masası tema seçici · **OS geneli pano** (`sysClipboard` — input dışı Ctrl+C/X seçimi panoya yazar, Ctrl+V tarayıcı davranışı) · **dock pencere önizlemesi** (hover'da açık pencere başlıkları + aktif rozeti, `.dock-preview`) — `e2e/themeDock.spec.ts` (2 test)
- [x] **Eksik tamamlama turu**: **Ekran görüntüsü** (`os/screenshot.ts` — getDisplayMedia onayıyla PNG yakala → `Ekran Görüntüleri/` klasörüne data-URL kaydet; kısayol PrintScreen/Ctrl+Shift+S + Denetim Masası butonu; Dosyalar'da `<img>` önizleme + data-URL indirme) · **Bildirim merkezi** (MenuBar zili —100 öğelik geçmiş + Tümünü temizle) · **Görüntü Stüdyosu bulut kaydetme** (fetch→dataURL, CORS'da dürüst hata) · **Masaüstü Özellikler** (kısayol sağ tık → ad/kimlik/açıklama dialogu) · **Denetim Masası: Erişilebilirlik** (arayüz ölçeği %80–150 → `document.documentElement.style.zoom`, hareket azalt) **+ Tarih ve Saat** (24h/12h toggle + önizleme) — `e2e/extras.spec.ts` (3 test)
- [x] **Son rötuşlar (Windows dosya yöneticisi temeli)**: Files klavye kısayolları Ctrl+C/X/V/Z + F2 + Delete (input odaklıyken devre dışı); **tek seviye Geri Al** (`store.fsUndo` — sil/taşı/yeniden adlandır/yapıştır öncesi an, tek save'li); **çoklu seçim** (Ctrl aç/kapa, Shift aralık, "N öğe seçildi" çubuğu + toplu Kopyala/TAşı/Sil); **sürükle-bırak** (klasöre ve boş alana taşıma, `movePath` tek save) — `e2e/filesShortcuts.spec.ts` (3 test) + `tests/fsOps.test.ts` (4 test, copyInto/moveInto)
- [x] **Yazılım güncelleme mekanizması**: `os/update.ts` (semver compare + GitHub Releases latest kontrolü, çevrimdışı sessiz düşüş) — Ayarlar → Güncelleme sekmesi (mevcut sürüm, kontrol butonu, yeni sürüm varsa release linki + yenile) + masaüstü açılışında oturumda bir kez otomatik bildirim (`notify`) — `tests/update.test.ts` (3 test, semver sıralaması)
- [x] **Donanım driver envanteri**: ISO paketlerinde pciutils/usbutils/hwinfo/libinput/bluez/sof-firmware + `babel-hwreport` tek komut rapor + `babel-install --nvidia` + Hyprland `input:touchdevice` (tablet/dokunmatik) — PR #65
- [x] **Windows tarzı sağ tık menüsü**: `Files.tsx` — öğe menüsü (Aç, Kopyala, Taşı, Yapıştır[klasöre], Yeniden Adlandır, Sil, Özellikler) + boş alan menüsü (Yeni klasör/dosya, Yapıştır); Özellikler künyesi (ad/tür/boyut/yol/tarih); `fs.ts` `copyInto`/`moveInto` (çakışmada "ad - kopya") + store `fsClipboard`/`pasteInto` (diskSession.save ile kalıcı) — `e2e/filesContext.spec.ts` (2 test)
- [x] **Denetim Masası** (Windows Control Panel): `apps/ControlPanel.tsx` — 4 kategori: Programlar ve Özellikler (yerleşik + kurulmuş tüm programlar, arama, Kaldır/Kur), Sistem (CPU/bellek/GPU/ekran/depolama/ürün), Görünüm (ikon/saat/efekt toggle + duvar kâğıdı seçici), Ağ (durum + bağlantı denemesi) — `e2e/controlPanel.spec.ts` (3 test), `desktop: true` kısayolu, `control.webp` ikonu (resvg hattı)
- [x] Erişilebilirlik matrisi: `e2e/a11y.spec.ts` axe-core taraması (critical/serious sıfır hedefi, yalnız ana masaüstü + Ayarlar, chromium'da tek tur). Eşzamanlı yazma: `createDiskSession` çift-check + conflict zaten korumalı (`fs.test.ts`) — atomik CAS yokluğu ölçülmüş sınır olarak README'de. **Ana uygulama CSP uygulandı** (`index.html` meta + `tests/securityMeta.test.ts`): `unsafe-eval` bilinçli — runInSandbox runner'ı srcdoc'ta `(0,eval)` kullanır; `withAppCSP`'li uygulama iframe'leri eval'siz kalır (intersection korur). Kök neden teşhisi PR #67

## Katkı vermek
En hızlı katkı: **kendi dilini yerleşik paket yap** (`docs/LANGUAGES.md` — 10 dakika).
Hata raporu ve fikirler için Issue aç; büyük değişiklikler için önce tartışalım.
