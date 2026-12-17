# İşletim Sistemi Kıyaslama — BabelOS vs. Windows / macOS / Linux / Mobil

> Kaynaklar: [Windows vs Linux vs macOS (2026)](https://softwarestore.ph/windows-operating-system-vs-linux-and-macos/) · [Linux vs Windows özellikleri](https://www.howtogeek.com/linux-beats-windows-at-these-things/) · [macOS Golden Gate vs Windows 11](https://www.pcmag.com/comparisons/macos-golden-gate-vs-windows-11-the-best-desktop-os-will-shock-you) · [PWA'ları mağazalara yayınlama](https://progressivewebapps.com/installation/app-stores/) · [Microsoft Store](https://en.wikipedia.org/wiki/Microsoft_Store)

## Karşılaştırma tablosu

| Özellik | Windows 11 | macOS | Linux (GNOME/KDE) | BabelOS |
|---|---|---|---|---|
| Pencere yönetimi / Snap | ✓ Snap Layouts | ✓ tiling | ✓ otomatik tiling | ✓ sürükle-bırak, maximize |
| Sanal masaüstü | ✓ | ✓ | ✓ (workspaces, KDE Activities) | ✓ 1–4 alan, Ctrl+Alt+Ok (PR #72) |
| Uygulama mağazası | Microsoft Store | App Store / Mac App Store | Flatpak/Snap depoları | ✓ BabelOS Mağazası + **harici mağaza kaynakları** (Microsoft Store / Google Play / Chrome Web Store — canlı çerçeve + çevrimdışı katalog aynası, PR #73) |
| Üçüncü taraf mağaza açma | ✓ (Epic vb.) | ✗ kısıtlı | ✓ | ✓ katalog URL/dosya + imza |
| Paket imzası / güven | Authenticator | Gatekeeper | apt imzalı repo | ✓ imza + güvenilir anahtar + iptal |
| Sistem bilgi ekranı | ✓ Ayarlar | ✓ Hakkında | ✓ | ✓ Denetim Masası (Güvenlik + Donanım) |
| Tema (koyu/aydınlık) | ✓ | ✓ | ✓ | ✓ (PR #70) |
| OS geneli pano | ✓ | ✓ | ✓ | ✓ Ctrl+C/X/V (PR #70) |
| Çoklu seçim / sürükle | ✓ | ✓ | ✓ | ✓ (PR #69) |
| Geri al (undo) | ✓ | ✓ | ✓ | ✓ (PR #69) |
| Sağ tık Windows menüsü | ✓ | ✓ | ✓ | ✓ (PR #64) |
| Kabuk / terminal | PowerShell/CMD | Terminal.app | bash/zsh | ✓ Terminal |
| Sürücü/donanım kurulumu | ✓ | ✓ | ✓ | ✓ ISO kurulum + sürücü dedektörü (PR #65) |
| UEFI/secure boot kurulumu | ✓ | ✓ | ✓ | ✓ OVMF (PR #60) |
| Güncelleme sistemi | Windows Update | Software Update | apt/dnf upgrade | ✓ imzalı güncelleme (PR #66) |
| AI asistan | Copilot | Siri/Apple Intelligence | dağınık | ✓ çoklu sağlayıcı |

## Bizde olmayanlar (açık farklar)

1. **Gerçek mağaza web arayüzlerinin çerçeve içi çalıştırılması** — Play Store / Microsoft Store sayfaları `X-Frame-Options` / `frame-ancestors` ile çerçeveyi engeller. Yaklaşımımız: canlı çerçeve denemesi + her zaman "yeni sekmede aç" + **çevrimdışı katalog aynası** (web karşılığı olan uygulamalar BabelOS tarayıcısında çalıştırılır). Kök çözüm: yerel mağaza aynası API'si (sunucu tarafı proxy) — sunucu gerektirir.
2. **Windows/macOS yerel ikili dosyalar (.exe/.app)** — web demosunda çalıştırmak mümkün değil. ISO/kurulum hedefinde Wine benzeri uyumluluk katmanı yol haritasında. Evrensel çalıştırıcı (`.bapp`/ilk-bayt) şimdilik mevcut paket biçimlerini route eder.
3. **Android APK çalıştırma** — Android runtime gerektirir. Play Store uygulamalarının web/PWA karşılıkları çalıştırılabilir; TWA/paket katmanı (bubblewrap) ISO hedefi için değerlendirilir.
4. **Donanım hızlandırma** — tarayıcı sınırları içinde (WebGL mevcut, gerçek GPU sürücüsü yok).
5. **Dosya sistemi diske bağlı değil** — kalıcı depolama localStorage/IndexedDB (ISO hedefinde gerçek disk).

## Sıraya alınanlar

- [x] **Ağ servisleri (smbd + sshd)** — ISO: Samba ev/genel paylaşımı + OpenSSH uzak kabuk; canlı ISO `exec-once`, kurulum `systemctl enable`; Denetim Masası → Ağ servis kartları (`docs/NET-SERVICES.md`, PR #84)

- [ ] Mağaza katalog aynası sunucu proxy'si (canlı mağaza verisi — çevrimdışı ayna yerine)
- [ ] ISO hedefi için Wine/Proton benzeri ikili uyumluluk katmanı araştırması
- [ ] Android TWA/paket köprüsü araştırması (bubblewrap/PWABuilder)
- [ ] Sistem Bilgisi "Hakkında" künye ekranı (donanım + OS derleme bilgisi)
