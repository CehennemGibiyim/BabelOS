# BabelOS özellik envanteri — başlangıç denetimi

Bu envanter, Windows 11 deneyimine dönüşümün başlangıç fotoğrafıdır; tamamlanma raporu değildir. Her satırda görünen UI ile gerçek işletim sistemi davranışı birbirinden ayrılır. “Kısmi” olan özellik Windows eşdeğeri sayılmaz.

| Alan | Repodaki mevcut temel | Durum / eksik olan gerçek sistem davranışı |
| --- | --- | --- |
| Masaüstü/kabuk | `src/ui/Desktop.tsx`, `DesktopApps.tsx`, `MenuBar.tsx`, `WindowFrame.tsx`; Başlat, pencere, Dock görev çubuğu, çoklu çalışma alanı; masaüstü kısayolu yeniden adlandırma/gizleme ve geri gösterme, simge sıralaması/otomatik düzenleme tercihlerini kalıcı tutma, özel vurgu rengi ve görev çubuğu hizası/gizleme. | Kısmi. Pencere sürükleme snap'i (kenar yarımları ve köşe çeyrekleri) ve Meta+ok ile sol/sağ yarım-yukarı büyütme eklendi; Dock hizası ve otomatik gizlemesi ayarlanabilir. Üst sistem menüsü ve sci-fi görsel dili Windows 11 kabuğuyla aynı değil; gelişmiş Snap Layouts, gerçek sistem tray/quick settings ve donanım bağlantıları denetlenmeli. |
| Dosya Gezgini | `src/apps/Files.tsx`; “Bu Bilgisayar”da Babel daemon üzerinden salt okunur `lsblk` disk/bölüm envanteri; Electron'da kullanıcı seçimiyle açılan geçici yerel klasör izni; listeleme, 1 MiB metin ve imza doğrulamalı PNG/JPEG/GIF/WebP önizlemesi (5 MiB sınır), klasör oluşturma, özellikleri görüntüleme, yeniden adlandırma, dosya kopyalama/taşıma ve seçili klasör içi geri dönüşüm deposu; izni kapatınca token iptal edilir. GitHub/web demo için C:/D:/E: örnekleri açıkça etiketlidir. | Kısmi. Yerel klasör işlemleri (metin önizleme, klasör oluşturma, rename/copy/move ve seçili ağacın içinde kalıcı `.babelos-recycle` deposuna taşıma/geri yükleme ve açık onaylı boşaltma); bu henüz masaüstü çöp kutusuyla bütünleşik değildir. Görsel/PDF önizlemesi, tam geri dönüşüm kutusu arayüzü, gerçek bölümlere gezinme, bağlama/çıkarma ve ayrıcalıklı disk işlemleri eksik. Web demosu asla ziyaretçinin gerçek disklerini gösteremez. |
| Terminal | `src/apps/Terminal.tsx`, `src/os/shell.ts`; Babel komut yorumlayıcısı ve sanal FS komutları. | Gerçek Bash/Zsh/PowerShell oturumu değil. İki ayrı profil (Linux shell ve açık kaynak PowerShell 7), PTY, süreç/iş kontrolü, sekme/bölme ve izin sınırları eksik. |
| Ayarlar | `src/apps/Settings.tsx`, `settingsWindows.css`; koyu/açık/sistem teması, duvar kâğıdı, vurgu rengi, çalışma alanı ve görev çubuğu sol/orta hizası. | Kısmi. Dynamic Lighting/RGB donanım kontrolü yok. Windows Settings bilgi mimarisi var; ağ, Bluetooth, ses, ekran, güç, yazıcı, kullanıcı, güncelleme gibi tüm gerçek host kontrollerinin mevcut/çalışır olduğu anlamına gelmez. |
| Denetim Masası/Görev Yöneticisi | `ControlPanel.tsx`, `Monitor.tsx`; sistem benzeri paneller. | Her sayfa için veri kaynağı ve gerçek host işlemi tek tek izlenmeli; yalnız UI veya simüle ölçüm gerçek ayar sayılmaz. |
| Uygulama mağazası | `src/apps/Store.tsx`, `src/os/catalog.ts`, `packages.ts`; imzalı Babel eklenti kataloğu ve `.bapp` akışları. | Windows Store / genel Linux paket yöneticisi değildir. Flatpak/resmi depolar ve Android kaynakları için güvenli kaynak adaptörleri ve kaldırma/güncelleme yaşam döngüsü eksik. Play Store/Microsoft Store uyumluluğu koşullu ve garanti edilemez. |
| Çalıştırma uyumluluğu | `src/os/runtime.ts`, Babel Guard, Android/Wine ön kontrolleri. | Uzantı tanıma kurulum/çalıştırma garantisi değildir. Her runtime'ın lisans, paket kaynağı, sandbox, ağ ve gerçek uygulama test matrisi ayrı. Wine EXE/MSI güvenlik kapısı kapalı kalır. |
| İkon/tema | `src/ui/AppIcon.tsx`, `src/os/appmeta.ts`, `src/assets/apps`; uygulama başına ayrı ikonlar; Fabrika'ya özgü ikon. Görünüm ayarlarında ve masaüstü kısayolu → Özellikler penceresinde paketlenmiş ikonlardan kalıcı görsel geçersiz kılma. | Kısmi. Harici kullanıcı görseli yükleme, lisans manifestli tema paketi ve hareketli ikon/reduced-motion hâlâ eksik. |
| Ağ ve donanım | `src/apps/ControlPanel.tsx`, `src/os/buildkit.ts` ve daemon API'leri. | Servis/aygıt kapsamı, gerçek donanım testleri ve başarısız/izin gerektiren durumların UI eşlemesi ayrıca envanterlenmeli. |
| Kurulum, güncelleme, güvenlik | ISO build/install smoke, Babel Guard, güncelleme ve Wine güvenlik kontrolleri. | Önceki CI belirli Linux kurulum yollarını doğruladı; tüm donanım, güç/ağ ve üçüncü taraf uygulama uyumluluğunu kanıtlamaz. On-access Guard uygulanmadı. |

## Denetimden çıkan ilk uygulama sırası

1. Kabuk bilgi mimarisini ve ortak Fluent-esintili tasarım sistemini belirle; var olan her ekranı aynı görsel/klavye standardına getir.
2. Sanal dosya alanı ile gerçek host dosya/disk görünümünü kesin olarak ayır; önce salt okunur gerçek disk envanteri ve “Bu Bilgisayar” görünümünü doğrula.
3. Mevcut terminale gerçek kullanıcı PTY backend'i eklemeden önce tehdit modeli/izin sınırını belirle; Linux profili ve PowerShell 7 profilini ayrı, dürüst biçimde sun.
4. Ayar kategorilerini UI → daemon/servis → komut/DBus → test şeklinde haritala; en yüksek kullanım alanı Ağ, Ses, Ekran, Bluetooth, Güç ve Depolama.
5. Mağaza kaynaklarını resmi/imzalı/açık kaynak önceliğiyle genişlet; platform sertifikasyonu isteyen mağazalar için uyumluluk sınırlarını göster.
6. Kısayol özellikleri/ikon seçiciyi lisanslı, kendi paketimiz olan ikon kataloğuyla tamamla.

Her alanın kabul ölçütü ürün yol haritasındaki “tamamlandı sayılma kuralı”dır. Gerçek test kanıtı olmadan UI varlığı tamamlanma sayılmaz.
