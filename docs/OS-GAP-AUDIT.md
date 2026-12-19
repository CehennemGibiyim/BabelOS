# BabelOS işletim sistemi fark analizi ve çalışma sırası

Durum: 2026-12-13. Bu, “tüm işletim sistemleri eksiksiz denetlendi” iddiası değildir. Windows, macOS, Linux masaüstleri ve mobil platformların kullanıcıya dönük temel yeteneklerini BabelOS deposundaki kanıtla karşılaştıran, güncellenecek bir iş envanteridir. Bir özelliğin arayüzde görünmesi, yerel çekirdek/donanım üzerinde çalıştığı veya üretime hazır olduğu anlamına gelmez.

## Ürün katmanları — birbirinden ayrı doğrulanmalı

| Katman | Mevcut durum | Doğrulama sınırı |
|---|---|---|
| Web masaüstü | React/Vite masaüstü kabuğu; sanal pencere, dock, dosya modeli ve uygulamalar | Tarayıcı ve depolama izinleriyle sınırlı; çekirdek, süreç ve donanım yönetmez |
| Electron paketi | Web kabuğunu yerel pencere içinde açan Windows/Linux paketi | ISO/ikinci işletim sistemi değildir; yerel uygulama uyumluluğu veya sistem yöneticisi değildir |
| Arch tabanlı ISO | `src/os/buildkit.ts`, archiso profili, `babeld`, `babel-install`; CI’da ISO build, QEMU boot ve install smoke akışları | CI sanal makinesi testi gerçek bilgisayar, GPU, Wi-Fi, ses, firmware ve güç yönetimi testi değildir |
| Uyum katmanları | Waydroid ve Wine için önkoşul/kurulum araştırması ve kısıtlı yardımcılar | Waydroid gerçek cihazda çalıştırılmadı; Wine EXE çalıştırma güvenlik incelemesi NO-GO ve kapalı |

## Özellik farkları ve kanıt durumu

| Alan | BabelOS’ta bulunan / doğrulanmış | Açık fark veya sınırlama | Öncelik |
|---|---|---|---|
| Başlat/uygulama keşfi | Başlat paneli, uygulama arama, sabit uygulamalar, Launcher, güç seçenekleri | Windows 7 benzeri tam kişiselleştirme, son kullanılanlar/Belgeler, kullanıcı tarafından yönetilen sabitleme ve ayrı sistem ayarları hâlâ sınırlı | P1 |
| Pencere ve çalışma alanı | Pencereler, dock, 1–4 sanal çalışma alanı, temel pencere eylemleri | Gelişmiş döşeme, görev görünümü, uygulama bazlı çoklu pencere davranışı ve gerçek compositor davranışları karşılaştırmalı test edilmeli | P1 |
| Dosyalar | Sanal dosya sistemi, klasörler, kopyala/taşı/çöp/geri yükle ve JSON yedekleri | Web’deki dosya modeli gerçek disk değil; ISO yerel dosya erişimi, izinleri, çıkarılabilir sürücüler ve kurtarma ayrıca doğrulanmalı | P0 |
| Yıkıcı ISO kurucusu | Varsayılan kapalı; root, gerçek blok disk, disk-tipi, bağlı bölüm reddi ve tam hedef yolu korumaları testlerle kapsanıyor; son ISO workflow'unda UEFI QEMU kurulum smoke'u geçti | QEMU sanal diskiyle test, gerçek kullanıcı diski/firmware çeşitliliğini kanıtlamaz; gerçek makinede kurulum hâlâ cihaz doğrulaması bekliyor | P0 |
| Uygulama kurulumu | BabelOS paketleri/imza ve Flatpak yöneticisi; ISO hedefi için bazı kurulum planları | Windows EXE çalıştırma kapalı; Waydroid APK akışı tamamlanmadı; Microsoft Store/Google Play yerel istemcileri yok | P0 |
| Güncelleme/kurtarma | Web sürüm denetimi; ISO tarafında tam imzalı Arch güncelleme ve Snapper geri alma akışı; sahte pacman/Snapper komutlarıyla başarısız yükseltme, pre/post snapshot hatası, geçersiz geri alma kimliği, onaysız iptal, açık onay ve eşzamanlı güncelleme kilidi testleri | Güvenli atomik güncelleme, başarısız açılışta otomatik geri dönüş, kullanıcı verisi koruma ve gerçek makine testleri tamamlanmalı | P0 |
| Güvenlik | CSP, imza doğrulama, eklenti iptali, sandbox politikaları ve çeşitli negatif testler | ISO tehdit modeli, ayrıcalık sınırları ve Wine güvenlik kapısı tamamlanmadı; tarayıcı iframe’i OS process sandbox’ı değildir | P0 |
| Donanım | `babel-hwreport` envanteri (UEFI, Wi-Fi, Bluetooth, PipeWire/ALSA, pil, ekran); ISO'ya NetworkManager, PipeWire/WirePlumber ve Bluetooth oturum başlangıcı eklendi | Gerçek cihaz matrisi hâlâ yok: GPU, Wi-Fi, ses, kamera, touchpad, uyku/uyanma, harici ekran, farklı diskler ve firmware | P0 |
| Ağ | Web ağ durum yüzeyi; ISO’da sshd/Samba/nftables yapılandırması | Wi-Fi arayüz/yönetim, VPN, captive portal, ağ değişimi, güvenli varsayılanlar ve gerçek ağ testleri | P1 |
| Erişilebilirlik | Klavye/odak iyileştirmeleri, ölçek, hareket azaltma, axe taramasının bir alt kümesi | Ekran okuyucu, yüksek kontrast, tüm uygulamalar ve gerçek Windows/Linux yardımcı teknolojileriyle tam denetim yok | P1 |
| Yedekleme/veri koruma | Sanal disk dışa/içe aktarma ve sınırlı geri yükleme noktaları | Yerel ISO için belgelenmiş, test edilmiş, şifreleme/harici disk içeren felaket kurtarma akışı gerekli | P1 |
| Mobil | Duyarlı web kabuğu ve sınırlı mobil Playwright projeleri | Android/iOS gerçek cihaz, arka plan, bildirim, dosya seçici, klavye ve erişilebilirlik doğrulaması yok | P2 |

## Sıralı yürütme planı

1. **P0 güvenlik ve temel doğruluk:** Wine kapısını kapalı tut; ISO kurulum/güncelleme/kurtarma betiklerini tehlikeli yan etkiler için negatif test et; web uygulamalarındaki sanal/gerçek davranış iddialarını doğrula.
2. **P0 fiziksel donanım matrisi:** desteklenen cihaz sınıflarını tanımla; QEMU’da boot/install regresyonunu sürdür; gerçek donanım testini yalnızca cihaz erişimi olduğunda raporla, CI sonucu gibi göstermeden.
3. **P0 temel ürün bütünlüğü:** açılış, kullanıcı/oturum, uygulama yönetimi, dosya/depolama ve güncelleme/kurtarma yollarını uçtan uca senaryolarla kapat.
4. **P1 masaüstü kullanım akışları:** başlat menüsü seçenekleri, pencere döşeme, arama, görev görünümü, erişilebilirlik ve ağ/cihaz ayarları; her özellik için e2e ve küçük ekran testi.
5. **P1 platform uyumluluğu:** Waydroid ve Wine için güvenlik/çekirdek koşulları, lisans/dağıtım ve gerçek donanım kontrolleri tamamlanmadan yerel çalıştırma iddiası ekleme.
6. **P2 platform genişletme:** mobil tarayıcılar ve çevre birimleri; gerçek cihazlara dayalı uyumluluk tablosu.

## Her iş için kabul ölçütü

- Açık fark, dosya/özellik ve gerçek kapsamıyla yazılır; web benzetimi ile ISO yerel davranışı karıştırılmaz.
- Başarılı akışın yanında izin reddi, bozuk veri, çevrimdışı durum, iptal ve başarısız kurulum/güncelleme negatif testleri bulunur.
- Otomatik test, üretim build ve `git diff --check` çalıştırılır; ilgili E2E testleri mevcut tarayıcı CI’ında doğrulanır.
- README görseli yalnızca görünür tasarım değiştiğinde güncellenir; CI/VM testleri gerçek donanım testinden açıkça ayrılır.
- Test edilmemiş donanım, mağaza, sürücü veya yerel çalıştırma desteği tamamlandı olarak işaretlenmez.
