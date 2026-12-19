# Babel Guard — ClamAV tabanlı ücretsiz zararlı yazılım koruması

Babel Guard, BabelOS'un deneysel archiso/diske kurulum akışına ClamAV'ı ekleyen açık kaynaklı bir entegrasyondur. ClamAV GPL-2.0 lisanslıdır; BabelOS burada motoru yeniden yazdığını veya ticari antivirüslerle eşdeğer koruma sağladığını iddia etmez. Paket ve imza veritabanı Arch'ın imzalı depolarından/ClamAV'ın resmi imza güncelleme mekanizmasından gelir. Hiçbir ücretli servis veya API anahtarı gerekmez.

## Bu değişiklik ne sağlar?

- ISO profilinde ve BabelOS disk kurulum paket listesinde `clamav` bulunur.
- Kurulumdan sonra `babel-guard-update.timer`, ağ hazır olduktan sonra ilk güncelleme için 10 dakika bekler; sonrasında yaklaşık 24 saatte bir `freshclam` çalıştırır. Kalıcı timer, kapalı olunan zamanda kaçırılan çalışmayı açılışta telafi etmeye çalışır.
- `babel-guard status` motoru, imza dosyalarını/güncellik yaşını ve günlük timer'ı kontrol eder; imza veritabanı 7 günden eskiyse başarısız durum bildirir.
- `babel-guard scan <dosya-veya-dizin>` seçilen yolu özyinelemeli tarar ve yalnızca bulguları gösterir. `babel-guard self-test`, zararsız EICAR test dizgesini geçici dosyada oluşturup algılanmasını doğrular ve dosyayı temizler. Silme/karantina yoktur; tarama hedefi kullanıcı tarafından açıkça seçilir.
- Çıkış kodları ClamAV semantiğidir: 0 temiz, 1 tespit, 2 tarama hatası. Güncelleme başarısını `systemctl status babel-guard-update.timer` ve `journalctl -u babel-guard-update.service` ile denetleyin.

## Bilinçli sınırlar / yapılmayanlar

Bu, çekirdek seviyesinde gerçek zamanlı koruma değildir; dosya indirme anında otomatik tarama, e-posta/web trafiği taraması, davranışsal/heuristic EDR, rootkit tespiti, otomatik temizleme veya merkezi yönetim vaat etmez. İlk imza veritabanı ISO içine sabitlenmez; ilk güncelleme için internet gerekir ve başarısız güncelleme sessizce “korunuyor” diye sunulmamalıdır. Günlük imza yenileme yalnızca ClamAV'ın resmi imza akışını kullanır.

Yeni/henüz imzası olmayan zararlıları otomatik öğrenip doğrulanmış imzaya dönüştürmek güvenilir biçimde mümkün değildir. Rastgele “virüs paylaşım” feed'lerini otomatik çekmek; zararlı örnek indirme, gizlilik, yanlış pozitif, lisans ve tedarik zinciri riskleri doğurur. Babel Guard bu tür kaynakları kullanmaz; örnekleri çalıştırmaz ve dışarı sızdırmaz. ClamAV'ın imzaları da tüm zararlıları yakalamayı garanti etmez; güncel veritabanı tek başına güvenlik sınırı değildir.

## Güvenli kullanım

Güncelleme ve tarama durumunu kurulumdan sonra doğrulayın; önemli verilerin çevrimdışı yedeğini tutun; yazılımı yalnızca imzalı depolardan kurun. Bir bulgu çıkarsa dosyayı çalıştırmayın, yolunu ve tarama günlüğünü inceleyin; otomatik silme olmadığı için yanlış pozitiflerde veri kaybı riski azaltılır. Güvenlik olayı yanıtı ve karantina sistemi ayrıca tasarlanıp tehdit modeli/testleri yapılmadan eklenmemiştir.

## Kapsam / sonraki olgunlaşma adımları

Önce kurulu ISO'yu temiz VM'de test ederek ClamAV paketi, ilk imza çekimi, timer, tarama ve hata durumlarını doğrulamak gerekir. Sonra (1) güncelleme yaşı/sağlık göstergesi ve kullanıcı onaylı karantina, (2) indirilen dosyalarda tarama köprüsü ve tarama başarısızsa açık uyarı, (3) imzalı ve lisans/mahremiyet incelemesinden geçmiş ek feed değerlendirmesi, (4) gerçek zamanlı koruma için Linux fanotify/ClamAV on-access yeteneklerinin performans ve kapsam testleri ele alınabilir. Bunlar henüz uygulanmış özellikler değildir.
