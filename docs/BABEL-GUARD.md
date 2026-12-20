# Babel Guard — ClamAV tabanlı ücretsiz zararlı yazılım koruması

Babel Guard, BabelOS'un deneysel archiso/diske kurulum akışına ClamAV'ı ekleyen açık kaynaklı bir entegrasyondur. ClamAV GPL-2.0 lisanslıdır; BabelOS burada motoru yeniden yazdığını veya ticari antivirüslerle eşdeğer koruma sağladığını iddia etmez. Paket ve imza veritabanı Arch'ın imzalı depolarından/ClamAV'ın resmi imza güncelleme mekanizmasından gelir. Hiçbir ücretli servis veya API anahtarı gerekmez.

## Bu değişiklik ne sağlar?

- ISO profilinde ve BabelOS disk kurulum paket listesinde `clamav` bulunur.
- Kurulumdan sonra `babel-guard-update.timer`, ağ hazır olduktan sonra ilk güncelleme için 10 dakika bekler; sonrasında yaklaşık 24 saatte bir `freshclam` çalıştırır. Kalıcı timer, kapalı olunan zamanda kaçırılan çalışmayı açılışta telafi etmeye çalışır.
- `babel-guard status` motoru, imza dosyalarını/güncellik yaşını ve günlük timer'ı kontrol eder; imza veritabanı 7 günden eskiyse başarısız durum bildirir.
- `babel-guard scan <dosya-veya-dizin>` seçilen yolu özyinelemeli tarar. `babel-guard self-test`, zararsız EICAR test dizgesini geçici dosyada oluşturup algılanmasını doğrular ve dosyayı temizler.
- Güvenlik → Babel Guard paneli yerel daemon üzerinden motor/imza/timer durumunu gösterir ve elle girilen kullanıcı dizini içindeki dosya/klasör yollarını tarar. API sabit `clamscan` argv'si kullanır, yolu daemon'ın kullanıcı köküne hapseder, tarama boyutu/derinliği/dosya sayısı/süresi sınırları uygular ve sonucu gösterir.
- Evrensel çalıştırıcıda seçilen dosya (20 MiB'a kadar) yalnızca yerel BabelOS daemon'una geçici, 0600 izinli dosya olarak aktarılır ve tarama sonunda silinir. ClamAV bulgusu veya hazır olmayan imza veritabanı `.bapp` kurulumunu durdurur; daemon yoksa web sürümü ana makineyi tarayamayacağını gösterir ve `.bapp` imza/güven kontrolleri yine uygulanır. Dosya BabelOS dışına gönderilmez.
- Otomatik silme yoktur. Elle taranan normal dosyada bulgu çıkarsa kullanıcı ayrıca onaylayarak yeniden tarama ve karantinaya taşıma başlatabilir. Karantina kullanıcı kökü içindeki erişimi kapalı (0700) dizindedir; taşıma atomiktir, tek-bağlantılı dosya şartı aranır ve SHA-256/orijinal yol/izin/zaman kaydı tutulur. Geri yükleme de ayrı onay ister, hiçbir dosyanın üzerine yazmaz ve dosyanın hâlâ zararlı olabileceği uyarısını verir. Yükleme taramasındaki geçici örnekler kalıcı karantinaya alınmaz.
- Çıkış kodları ClamAV semantiğidir: 0 temiz, 1 tespit, 2 tarama hatası. Güncelleme başarısını `systemctl status babel-guard-update.timer` ve `journalctl -u babel-guard-update.service` ile denetleyin.

## Bilinçli sınırlar / yapılmayanlar

Bu, çekirdek seviyesinde gerçek zamanlı koruma değildir; dosya indirme anında otomatik tarama, e-posta/web trafiği taraması, davranışsal/heuristic EDR, rootkit tespiti, otomatik temizleme veya merkezi yönetim vaat etmez. İlk imza veritabanı ISO içine sabitlenmez; ilk güncelleme için internet gerekir ve başarısız güncelleme sessizce “korunuyor” diye sunulmamalıdır. Günlük imza yenileme yalnızca ClamAV'ın resmi imza akışını kullanır.

Yeni/henüz imzası olmayan zararlıları otomatik öğrenip doğrulanmış imzaya dönüştürmek güvenilir biçimde mümkün değildir. Rastgele “virüs paylaşım” feed'lerini otomatik çekmek; zararlı örnek indirme, gizlilik, yanlış pozitif, lisans ve tedarik zinciri riskleri doğurur. Babel Guard bu tür kaynakları kullanmaz; örnekleri çalıştırmaz ve dışarı sızdırmaz. ClamAV'ın imzaları da tüm zararlıları yakalamayı garanti etmez; güncel veritabanı tek başına güvenlik sınırı değildir.

## Güvenli kullanım

Güncelleme ve tarama durumunu kurulumdan sonra doğrulayın; önemli verilerin çevrimdışı yedeğini tutun; yazılımı yalnızca imzalı depolardan kurun. Bir bulgu çıkarsa dosyayı çalıştırmayın, yolunu ve tarama günlüğünü inceleyin. Karantina yalnızca elle taranan normal dosyalarda kullanıcı onayıyla sunulur; geri yükleme de onay ister ve üzerine yazmaz.

## Kapsam kararı / bu sürümde yapılmayanlar

CI'da elle başlatılan Babel Guard smoke imzalı Arch depolarından ClamAV kurulumunu, resmi `freshclam` imza çekimini ve EICAR self-testini doğrular. Ayrıca QEMU install-smoke temiz bir hedef diske BabelOS'un Guard CI modunu kurar: üretim kurulum betiğinin ClamAV/NetworkManager paketleme ve Guard servis/timer kurulum dallarını kullanır, yalnızca ilgisiz masaüstü paketlerini atlar. Ardından güncelleme timer'ını etkinleştirip kurulu sistemi ilk açılışta başlatır; ilk imza güncellemesi, `babel-guard status` ve EICAR self-test başarılı olmazsa smoke başarısızdır. Bu, temiz CI VM'de ilk boot akışını doğrular; gerçek makine kurulumu, farklı donanım/ağ koşulları ve çevrimdışı ilk açılış için garanti değildir.

- Evrensel çalıştırıcıda kullanıcı tarafından seçilen 20 MiB'a kadar her dosya yerel daemon'a tarama için gönderilir. `.bapp` için bulgu veya tarama hatası kurulumu engeller; temiz ya da daemon'suz web sürümünde imzalı paket doğrulaması yine zorunludur. Diğer biçimlerde tarama sonucu gösterilir, fakat evrensel çalıştırıcı dosyayı otomatik çalıştırmaz ve desteklenmeyen güvenli bir sonraki adım üretmez.
- Yerel Electron kabuğunun webview indirmeleri 0700 izinli bekleyen klasöre alınır. 20 MiB'a kadar olan dosyalar kaydetme diyaloğundan önce yerel ClamAV'a gönderilir: temiz dosya için kullanıcı kaydetme konumunu seçer; tespit edilen tehdit yalnızca kullanıcı onaylarsa BabelOS karantinasına taşınır; daemon/scan hatasında kaydetmek için ayrıca açık onay gerekir. Reddedilen ya da taranamayan dosyalar silinmez, bekleyen klasörde bırakılır ve konumu açılır. Native Electron smoke testi, bu temiz indirme akışını gerçek `babeld` HTTP süreciyle; tespit ve açık onaylı karantina API sözleşmesini de aynı yerel test daemon'ıyla doğrular. Testte yalnızca sentetik ClamAV ikilisi ve EICAR test dizgesi kullanılır, gerçek zararlı örnek veya dış servis kullanılmaz. Evrensel çalıştırıcı dışındaki web demo indirmeleri host taramasına bağlanmaz.
- Ek imza feed'i eklenmemiştir. Ücretsiz/açık kaynak ve resmi ClamAV akışı dışındaki hiçbir feed, tedarik zinciri, lisans ve gizlilik incelemesi yapılmadan kullanılmamalıdır.
- Linux fanotify/ClamAV on-access gerçek zamanlı tarama kurulmamış, etkinleştirilmemiş veya performans/kapsam testinden geçirilmemiştir. Root ayrıcalıkları, iş yükü maliyeti ve yanlış pozitiflerde dosya erişimini kesme etkisi nedeniyle bunu bu sürümde etkinleştirmek güvenli bir varsayılan değildir. Değerlendirme kapıları ve VM test matrisi için [on-access planına](BABEL-GUARD-ON-ACCESS-PLAN.md) bakın; plan, özelliğin uygulandığı veya doğrulandığı anlamına gelmez.
