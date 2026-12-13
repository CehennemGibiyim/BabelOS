# Çok platformlu ürün, yerel AI ve sanallaştırma stratejisi

Durum: Aralık 2026. Bu belge karşılaştırma ve öneridir; burada önerilen yerel uygulamalar, VM yöneticisi, model indirme ve kurulum paketleri henüz uygulanmış veya cihazlarda test edilmiş değildir. BabelOS bugün bir tarayıcı masaüstüdür; gerçek çekirdek, hipervizör veya yerel uygulama uyumluluk katmanı değildir.

## İşletim sistemleri karşılaştırması

| Platform ve örnek | Öğrenilecek özellik / hedef | BabelOS'taki durum ve uygulanabilir yol |
| --- | --- | --- |
| Windows | Geniş uygulama ve sürücü ekosistemi; kurulum, kurtarma ve erişilebilirlik | Web demo mevcut. Windows için imzalı yerel kabuk/kurucu ve uygulama köprüsü henüz yok; Windows uygulamalarının tümü desteklenmez. |
| GNU/Linux (Debian, Fedora, Arch vb.) | Paket yöneticileri, açık kaynak ekosistemi, KVM ve özelleştirme | Deneysel archiso üretim kiti var ama uçtan uca açılış/kurulum doğrulanmadı; güvenli ilk adım izole VM'de salt canlı açılış. |
| macOS | Native uygulama dağıtımı, erişilebilirlik, enerji yönetimi ve Virtualization framework | Web demo teorik olarak desteklenen tarayıcıda; gerçek Mac/Safari testi yok. Yerel kabuk, imzalama/notarizasyon ve sanallaştırma ayrı işlerdir. |
| Android / AOSP | Dokunma, izinler, pil ve cihaz çeşitliliği | Web arayüzü ve sınırlı mobil benzetim mevcut; yerel paket, gerçek cihaz, ekran klavyesi ve TalkBack testi yok. AVF tüm cihazlarda kullanılamaz. |
| iOS / iPadOS | Dokunmatik erişilebilirlik, uygulama yaşam döngüsü, enerji yönetimi | Web için sınırlı WebKit benzetimi var; gerçek Safari/VoiceOver testi yok. Web sayfası yerel hipervizör değildir; platform ve mağaza kuralları ayrıca incelenmeli. |
| ChromeOS / ChromiumOS | Web öncelikli kabuk, isteğe bağlı Linux ortamı ve izolasyon | Web demo mevcut; gerçek Chromebook ve Linux ortamı testi yok. Linux desteği cihaz/yönetim politikasına bağlıdır. |
| FreeBSD ve diğer BSD'ler | Güvenlik, ağ, dokümantasyon, lisans ve paketleme | Desteklenen tarayıcıda web hedeflenir; gerçek tarayıcı/yerel paket/VM testi yok. Linux araçlarının doğrudan çalışacağı varsayılmamalı. |
| Haiku, ReactOS ve diğer açık sistemler | Farklı masaüstü ve uyumluluk yaklaşımları | Web motoru ve sistem özellikleri ürün/sürüme bağlıdır; doğrulanmış destek veya ikili uyumluluk iddia edilmez. |

Mobil benzetim fiziksel cihaz, platform tarayıcısı veya ekran okuyucu testi değildir. Hedef evrensel ikili uyumluluk değil; her platformun yetki, mimari ve lisans sınırları içinde ölçülmüş ortak kullanıcı deneyimidir.

## Önerilen mimari

1. **Web demo:** GitHub Pages üzerinde statik HTML, tarayıcı sanal diski, mevcut iframe sınırları; Pages bir model sunucusu veya hipervizör çalıştırmaz. Web demo gerçek donanımı yönetmez.
2. **Yerel masaüstü kabuğu (gelecek):** web arayüzü ile yetkileri sınırlandırılmış, açık kullanıcı onayı gerektiren yerel servis. Windows, macOS ve Linux için ayrı paketleme, imzalama ve güncelleme planı; keyfi shell/VM komutlarını web içeriğine açmama. Hangi araç setinin kullanılacağı lisans, boyut ve güvenlik ölçümleriyle seçilmeli.
3. **Yerel AI adaptörleri (kademeli):** mevcut Ollama API'sinin yanında protokol uyumlu yerel sunucu adaptörleri, yetenek beyanı, hata gösterimi, kullanıcı seçimi. Metin, görüntü, ses ve 3B/modelleme farklı motor ve modeller gerektirir; hepsi tek model veya API değildir. Bulut ve yerel istekler açıkça ayrılmalı, buluta otomatik gizli geçiş yapılmamalı.
4. **Yerel VM yöneticisi (ayrı gelecek bileşen):** kullanıcı tarafından sağlanan lisanslı ISO/disk görüntüsü, sanal disk, CPU/RAM sınırları, ağ ve paylaşımların açık izinleri. Önce Linux x86-64 üzerinde QEMU/KVM ile yalnızca geçici sanal diskte açılış; sonra macOS HVF ve Windows WHPX gibi platformlar ayrı ayrı test edilir. Yedek ve anlık görüntü VM sınırına ve konuk işletim sistemine göre tasarlanmalı. Donanım hızlandırma veya GPU paylaşımı garanti edilmez.
5. **Kurulum ürünü:** önce CI içinde tekrarlanabilir Linux canlı ISO derleme, bütünlük özeti ve izole VM açılış testi; ardından geri yükleme ve yıkıcı kurulum güvenliği. Mevcut kurucu kapalı kalmalı; gerçek diske yazma bağımsız inceleme olmadan açılmamalı. Masaüstü uygulama kurucusu ile önyüklenebilir OS ISO'su farklı ürünlerdir.

VM ile farklı bir işletim sistemini çalıştırmak ile uyumluluk katmanında tek bir uygulamayı çalıştırmak farklıdır. Donanımla aynı mimaride hızlandırılmış VM mümkün olabilir; farklı mimari emülasyonu daha yavaş olabilir. Konuk sistem ve uygulamaların lisansları ayrıca geçerlidir. macOS sanallaştırması için Apple donanım, platform ve lisans koşulları dikkate alınır. Web demosuna gerçek VM desteği eklenmiş değildir.

## Ücretsiz ve cihazı yormayan AI için gerçekçi hedef

- Uygun lisanslı açık ağırlıklı model ve yerel çalışma, internet olmadan model başına bulut kullanım ücreti olmaksızın kullanılabilir; ilk model edinimi, güncellemeler ve cihaz/elektrik maliyeti ayrı konulardır. Model lisansı ve ağırlıkların dağıtım koşulları motor lisansından farklı olabilir. Her açık ağırlık modeli açık kaynak değildir.
- Sınırsız bağlam, hız veya tüm ticari/kapalı modellerin ücretsiz yerel çalışması garanti edilemez. Kapalı modellerin ağırlıkları genelde kullanılamaz; bulutun hesabı, kotası ve ücreti sağlayıcıya bağlıdır. Her açık kaynak kodunu topluca dahil etmek de teknik ve lisans açısından doğru değildir: bağımlılıklar tek tek incelenir, lisans/atıf, güvenlik ve bakım envanteri tutulur.
- Küçük/kuantize modeller, kontrollü bağlam uzunluğu, isteğe göre model yükleme, tek işlem kuyruğu ve kullanıcıya görünür kaynak bütçesi önerilir. RAM/VRAM, cihaz mimarisi, batarya ve termal durum ile gerçek ölçüm gereklidir. Bağlam büyüdükçe bellek tüketimi artabilir; her cihazda akıcı çalışma sözü verilmez.
- Ollama sunucusuna bağlanmak kendi başına yerellik garantisi değildir: sunucu uzakta veya seçilen model bulut modeli olabilir. Verinin nereye gittiğini doğrulayın. API'yi herkese açık ağa açmayın; tarayıcı CORS ve yerel ağ izinleri bağlantıyı engelleyebilir. Nucleus bir LLM değildir.

## Ölçülebilir sıralama ve kabul kapıları

1. **Şimdi:** mevcut web demosunda yerel model keşfini kullanıcı isteğine bağlı sun; sahte/ulaşılamayan sunucuyu ve boş listeyi hata göstermeden başarı sayma. Gerçek Ollama bağlantısını Windows, macOS ve Linux'ta elle doğrula; bu ortamda Ollama kurulmuş değildir.
2. **Platform matrisi:** Windows/Chrome+Edge, macOS/Safari+Chrome, Linux/Firefox+Chromium, Android/Chrome+TalkBack, iOS/Safari+VoiceOver ve ChromeOS'ta gerçek cihaz testleri. Sürüm, cihaz, sonuç ve erişilebilirlik hataları kaydedilmeli; BSD ve diğerleri ayrıca gönüllü testleriyle genişletilmeli.
3. **Yerel AI MVP:** tek makinede metin modeli; kullanıcı açıkça sunucu/model seçer, indirme/çalıştırma durumu ve lisans kaynağı gösterilir, çevrimdışı modda ağ kullanımı izlenir. Küçük modellerle RAM, ilk yanıt süresi, token/s ve boşta güç ölçülür. Görüntü/ses/3B ayrı entegrasyonlardır.
4. **Paketleme ve VM prototipi:** yalnızca sanal diskte çalışan tekrarlanabilir Linux ISO + QEMU duman testi; sonra her platform için imzalı uygulama ve donanım hızlandırma uyumluluk matrisi. Kurulum diski seçimi, silme onayı, kurtarma ve yedekler güvenlik incelemesine tabidir.
5. **Üretim kapısı:** erişilebilirlik, güvenlik, yedek geri yükleme, performans, lisans envanteri, güncelleme ve yeniden üretilebilir derlemelerin bağımsız incelemesi. Ölçülmemiş performans veya evrensel uyumluluk iddia edilmez.

## Kaynaklar

- [QEMU sistem emülasyonu ve platform hızlandırıcıları](https://www.qemu.org/docs/master/system/introduction.html)
- [Apple Virtualization framework](https://developer.apple.com/documentation/virtualization)
- [Android Virtualization Framework](https://source.android.com/docs/core/virtualization) ve [cihaza bağlı Linux geliştirme ortamı](https://source.android.com/docs/core/virtualization/usecases)
- [ChromeOS Linux geliştirme ortamı duyuruları](https://developers.google.com/chromeos/app-development/develop/news)
- [Ollama bağlam ve bellek ilişkisi](https://docs.ollama.com/context-length), [Ollama API model listesi](https://docs.ollama.com/api/tags)
