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

## Kapsam / sonraki olgunlaşma adımları

CI'da ClamAV imzaları, EICAR self-test, ISO build/boot smoke ve BabelOS kurulum smoke'u doğrulanmıştır; fakat tam ClamAV'lı BabelOS kurulumunu gerçek VM'de ilk imza çekimiyle henüz uçtan uca test etmedik. Sonraki olgunlaşma işleri: (1) tam ClamAV paketli kurulumun temiz VM'de ilk imza indirmesiyle uçtan uca testi, (2) daha geniş indirme/kurulum kaynakları için tarama köprüsü ve açık blok/uyarı davranışı, (3) imzalı ve lisans/mahremiyet incelemesinden geçmiş ek feed değerlendirmesi, (4) gerçek zamanlı koruma için Linux fanotify/ClamAV on-access performans ve kapsam testleri. Bunlar henüz uygulanmış özellikler değildir.
