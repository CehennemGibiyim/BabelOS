# İşletim Sistemi Kıyaslama — BabelOS vs. Windows / macOS / Linux / Mobil

> Bu belge tarihsel özellik kıyaslamasıdır; bazı tamamlandı/PR notları ve durumları eskimiş olabilir. Güncel, kanıta dayalı ürün katmanı ayrımı ve önceliklendirilmiş açıklar için [`OS-GAP-AUDIT.md`](./OS-GAP-AUDIT.md) ve [`ROADMAP.md`](./ROADMAP.md) kullanılmalıdır. Web demosu, Electron kabuğu ve ISO yerel sistemi eşdeğer sayılmaz.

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

1. **Gerçek mağaza web arayüzlerinin çerçeve içi çalıştırılması** — Play Store / Microsoft Store sayfaları `X-Frame-Options` / `frame-ancestors` ile çerçeveyi engeller. Yaklaşımımız: canlı çerçeve denemesi + her zaman "yeni sekmede aç" + **çevrimdışı katalog aynası** (web karşılığı olan uygulamalar BabelOS tarayıcısında çalıştırılır). **Kök çözüm uygulandı**: sunucu katalog proxy'si (`/babelapi/store-proxy`) — vite dev/preview (web demosu) + babeld (ISO) aynı whitelist kurallarıyla; Mağaza'da "Canlı başlığı çek" + canlı/ayna rozeti (`docs/STORE-PROXY.md`). GitHub Pages statik kaldığı için orada ayna modu yedektir.
2. **Windows/macOS yerel ikili dosyalar (.exe/.app)** — web demosunda çalıştırmak mümkün değil (tarayıcı sandbox'ı). **Araştırma tamamlandı**: `docs/WINE-COMPAT.md` (Wine mimarisi, DXVK/VKD3D/Proton, dürüst sınırlar) + Mağaza → Microsoft Store .exe durum kartı (PR #76). ISO paket yol haritası hazır; kurulum paketleri sıradaki ISO işlerinde.
3. **Android APK çalıştırma** — **Araştırma tamamlandı**: `docs/ANDROID-RUNTIME.md` (Waydroid/Redroid/AVD karşılaştırması) + `docs/TWA-BRIDGE.md` (bubblewrap/PWABuilder, iki yönlü köprü) + Mağaza → Google Play kartları (PR #74, #75). Web/PWA karşılıkları çalıştırılabilir; runtime ISO hedefi.
4. **Donanım hızlandırma** — web demosunda WebGL mevcut (tarayıcı sınırı); **ISO'da gerçek GPU**: sürücü dedektörü + kurulum (NVIDIA/AMD/Intel, PR #65), Hyprland donanım hızlandırmalı.
5. **Dosya sistemi diske bağlı değil** — web demosunda localStorage/IndexedDB (dürüst sınır); **ISO'da gerçek disk**: `babel-install` pacstrap + fstab + bootloader (PR #60–#65).

## Sıraya alınanlar

- [x] **Ağ servisleri (smbd + sshd)** — ISO: Samba ev/genel paylaşımı + OpenSSH uzak kabuk; canlı ISO `exec-once`, kurulum `systemctl enable`; Denetim Masası → Ağ servis kartları (`docs/NET-SERVICES.md`, PR #84)

- [x] Mağaza katalog aynası sunucu proxy'si (`/babelapi/store-proxy` — vite middleware + babeld endpoint, whitelist+https+200KB sınırı; Mağaza arayüzü canlı/ayna rozeti — `docs/STORE-PROXY.md`, PR #88)
- [x] ISO hedefi için Wine/Proton benzeri ikili uyumluluk katmanı araştırması (`docs/WINE-COMPAT.md`, PR #76)
- [x] Android TWA/paket köprüsü araştırması (`docs/TWA-BRIDGE.md` + `docs/ANDROID-RUNTIME.md`, PR #74–#75)
- [x] Sistem Bilgisi "Hakkında" künye ekranı (donanım + OS derleme bilgisi — Settings → Hakkında: CPU/bellek/GPU/platform + gerçek sürüm, PR #87)
