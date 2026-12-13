# BabelOS karşılaştırma ve uygulama haritası

Durum: Aralık 2026. Bu harita kaynak kodu incelemesidir; aşağıdaki hedefler tamamlanmış veya tüm cihazlarda test edilmiş değildir.

## Mevcut ürün ve sınırlar

BabelOS bugün React/Vite ile yazılmış, tarayıcıda çalışan bir masaüstü deneyimidir. Pencere yönetimi, uygulamalar, localStorage tabanlı sanal dosya sistemi ve iframe yürütücüsü vardır. Gösterilen çekirdek ve süreçler tarayıcı içi modellerdir; donanımı yöneten bir işletim sistemi çekirdeği değildir. ISO Stüdyosu bir Arch tabanlı derleme kiti üretir; kurulum ve canlı ortam uçtan uca doğrulanmış değildir. Depoda şu anda bir Pages iş akışı var, ISO iş akışı yoktur. Gerçek diskte kurulum güvenli kabul edilmemelidir.

## Karşılaştırma haritası

| Alan | BabelOS bugün | Windows / macOS / Linux gibi yerel OS'ler | Öncelikli açık |
|---|---|---|---|
| Çalışma ortamı | Modern tarayıcı, statik HTML | Çekirdek, sürücüler, yerel oturum | Tarayıcı/yerel sınırlarını açık tut; önce web uyumluluğunu test et |
| Uygulama uyumluluğu | Web ve sandbox JavaScript | Platforma özgü yerel uygulamalar ve API'ler | Evrensel yerel ikili uyumluluğu yok; format, lisans ve mimariye göre ayrı entegrasyon araştır |
| Depolama | Tarayıcıya bağlı sanal disk | Yerel dosya sistemleri, izinler ve yedekleme | Kota, silinme, dışa aktarma ve kurtarma testleri |
| Güvenlik | Kısıtlı iframe izolasyonu | Kullanıcılar, süreç izolasyonu, izinler, güncellemeler | Tehdit modeli, mesaj kaynağı doğrulaması, CSP ve bağımsız inceleme |
| Donanım | Tarayıcının izin verdiği API'ler | Sürücüler ve doğrudan donanım erişimi | Tarayıcı yetenek matrisi; yerel sürücüler ayrı bir proje |
| Ağ / AI | İsteğe bağlı servisler | Yerel ve ağ uygulamaları | CORS, gizlilik, erişilebilir hata durumları ve çevrimdışı kapsamı |
| Dil / erişilebilirlik | 11 yerleşik dil, hareket azaltma başlangıç tercihi | Platforma göre değişen kapsamlı erişilebilirlik | Tam çeviri, klavye/ekran okuyucu ve mobil testleri |
| Güncelleme / dağıtım | GitHub Pages, tek HTML çıktısı | İmzalı paketler ve güncelleme kanalları | CI, sürümleme, dağıtım doğrulaması ve güvenli güncelleme |

**Tüm işletim sistemlerini kapsama** hedefi, her yerel uygulamanın tarayıcıda çalışacağı anlamına gelmez. Gerçekçi ilk hedef, Windows, macOS, Linux, Android ve iOS üzerinde desteklenen tarayıcılarda ortak bir web kabuğudur. Yerel uygulama çalıştırma ancak platforma özel köprüler, uyumluluk katmanları veya uzak masaüstü gibi ayrı çözümlerle araştırılabilir; hiçbiri burada uygulanmış değildir.

## Sıralı çalışma planı

1. **Web temeli:** Pages, temiz kurulum, TypeScript ve üretim derlemesi çalışıyor. Chromium, Firefox ve WebKit masaüstü duman testleri CI’da var; gerçek mobil cihazlar ve markalı tarayıcılar ayrıca test edilmeli.
2. **Güvenlik ve veri:** iframe mesaj kaynağı, çıktı sınırı, disk yedekleme/geri yükleme ve kota ile eski sekme çakışmaları için temel kontroller var. JavaScript yürütücüsü ve HTML önizlemesi için kaynak kısıtlayan CSP var; ana uygulama için CSP, gerçek eşzamanlı yazmalar ve daha kapsamlı güvenlik testleri açık. Sekme çakışması denetimi atomik kilit değildir; tarayıcı izolasyonu tam güvenlik garantisi değildir.
3. **Erişilebilirlik ve kalite:** klavye, ekran okuyucu, hareket tercihi, dil kapsamı ve mobil pencere yönetimi için otomatik ve elle test matrisi kur.
4. **Platform entegrasyonları:** destek matrisi ve izin modelini belirle; dosya erişimi ve çevrimdışı yetenekleri tarayıcı bazında kademeli ekle. Yerel köprü veya uzak oturum için ayrı tasarım ve güvenlik incelemesi yap.
5. **Deneysel ISO:** sanal makinede tekrarlanabilir derleme, canlı açılış ve kurulum/kurtarma testleri; veri silen kurulum betiğini gerçek donanımda kullanmadan önce bağımsız doğrulama.

## Canlı sahneler

İki mevcut makine sahnesine ek olarak BabelOS logosunu kullanan Horizon reaktörü, Constellation gözlemevi ve Gateway geçidi; detaylı sahne görselleri ve Canvas üzerinde yerel olarak çizilen hareketli katmanlardan oluşur. Görünüm menüsünden seçilir; mevcut duraklatma, hız, sekme gizliyken durdurma ve hareket azaltma davranışlarını paylaşırlar. Aether, Nexus ve Singularity gezegen işlemcileri üç ek kurgusal sahnedir; gerçek hesaplama veya gezegen simülasyonu yapmaz. 2027 özel bir koleksiyondur, cihazın saatine göre otomatik değişmez. Test Merkezi bütün sahnelerde iki karenin piksel değişimini kontrol eder; bu görsel kalite veya performans testi yerine geçmez.

## Kod yürütücüsü güvenlik sınırı

JavaScript çalıştırıcısı ayrı ve `allow-scripts` dışında yetkisi olmayan, opak kökenli bir iframe kullanır. Bu çerçevenin kendi CSP'si bağlantıları ve varsayılan kaynak yüklemelerini engeller; form gönderimi ve base URL de kısıtlanır. JavaScript örneklerinin yürütülmesi için çerçevede inline script ve eval hâlâ gereklidir. HTML önizlemesi ayrı bir CSP kullanır: inline betik ve stil ile data/blob görsellerine izin verir, dış alt kaynakları, ağ bağlantılarını ve form gönderimini kısıtlar. Bu, dış kütüphane ve görsel kullanan örnekleri etkiler. Ana uygulamaya CSP uygulanmış değildir; AI servisleri, tek HTML derlemesi ve iframe'lerle uyum ayrıca tasarlanmalıdır.

Bu önlemler güvenilmeyen kod için tam güvenlik veya ağdan tamamen ayrılma garantisi değildir. Örneğin iframe kendi konumuna yönlendirilebilir, çalıştırılan kod kendi çıktısını/mesajlarını taklit edebilir ve sonsuz döngü tarayıcıyı kilitleyebilir; zaman aşımı her durumda müdahale edemez. Gizli verilerle bilinmeyen kodu çalıştırmayın. Sunucu tarafı izolasyonu veya bağımsız güvenlik incelemesi yapılmış değildir.

## Klavye erişimi: ilk iyileştirme

Kod düzenleyicisinde Tab ve Shift+Tab artık odağı normal şekilde taşır; girinti ayrı bir düğmeyle eklenebilir. Terminalde de Tab ile alandan çıkılır, komut tamamlama ayrı düğmeyle kullanılabilir. Bu alanlar erişilebilir adlara ve klavye odağı göstergesine sahiptir. Bunlar yalnızca belirli engelleri gideren başlangıç adımlarıdır; tüm uygulamalar, ekran okuyucular ve fiziksel mobil cihazlar henüz kapsamlı şekilde test edilmemiştir.

## Mobil test kapsamı

CI, masaüstü motorlarına ek olarak Playwright ile Pixel 7 benzetiminde Chromium ve iPhone 13 benzetiminde WebKit üzerinde sınırlı dokunma, pencere açma/küçültme/kapatma, kod çalıştırma ve yatay ekran duman testleri yürütür. Bunlar gerçek Android/iOS donanımı, ekran klavyesi, tarayıcı arayüzü veya ekran okuyucu testlerinin yerini tutmaz; diğer uygulamaların mobil uyumu ayrıca incelenmelidir.

## Tarayıcı depolama izni

Depolama ayarları StorageManager destekleniyorsa kalıcılık durumunu ve kaynağın yaklaşık kullanım/kota bilgisini gösterir; izin yalnızca kullanıcı düğmeye bastığında istenir. Tarayıcı talebi reddedebilir veya API'yi sunmayabilir. Kota tahmini localStorage'a özel değildir ve bazı veri türlerini kapsamıyor olabilir; localStorage yazma sınırını belirlemez. Kalıcı depolama dahi kullanıcı tarafından silinmeye, cihaz kaybına veya her tarayıcının kendi davranışlarına karşı garanti değildir. Tarayıcı dışına düzenli yedek gerekir; dışa aktarma yalnızca sanal diski içerir.

## Okunamayan disk kurtarma

Kayıtlı disk açılışta doğrulanır. Veri geçersizse veya desteklenen ağaç sınırlarını aşıyorsa özgün kayıt silinmez; ekrandaki geçici örnek diskin yazılması, sıfırlama ve normal disk yedekleme engellenir. Kullanıcı özgün ham veriyi indirebilir ve isterse doğrulanan bir JSON yedeğini onaylayarak geri yükleyebilir. Bu geri yükleme önceki kaydın yerini alır; ham indirme otomatik onarım veya geçerli yedek değildir. Disk hiç okunamıyorsa ham veri indirilemez ve yazma engellenir. Başka sekmede değişiklik kontrolü atomik değildir; tek sekme ve dış yedek önemlidir.

## Uygulama menüsü klavye odağı

Uygulamalar ve hızlı arama pencereleri açıkken arka plan etkileşimsizdir; Tab ve Shift+Tab odağı menü sınırları içinde döndürür. Kapatıldığında odak önceki öğeye döner. Uygulama açılarak çıkıldığında eski odağa zorla dönülmez. Bu, tüm pencereler ve ekran okuyucular için kapsamlı erişilebilirlik doğrulaması anlamına gelmez.

## Disk yapısı sınırları

Disk kaydedilmeden önce açılışta kullanılan aynı ağaç doğrulamasından geçirilir: kök dahil en çok 10.000 düğüm ve en çok 64 seviye derinlik. Sınırı aşan işlem reddedilir ve önceki disk korunur. Geri yükleme dosyası 32 MiB UTF-8 bayt ile sınırlıdır; indirilen yedek bu boyutu aşıyorsa uygulama uyarır ve bu dosya mevcut geri yükleme ekranıyla alınamaz. Tarayıcı kotası daha düşük olabilir; başarısız yazmada önceki kayıt korunur. Bu sınır yükseltmesi her diskin geri yüklenebileceğini garanti etmez.

## Kayıt sonuçlarının doğruluğu

Yazar ve terminal başarısız disk yazmasını başarı olarak bildirmez; Yazar metni kopyalanabilmesi için açık tutar. Test Merkezi dosya yazma/silme hatasını başarısızlık sayar. Fabrika uygulamaları ayrı uygulama listesine kurulup sanal diskteki kaynak dosyasına yazılamadığında bu kısmi durum açıkça belirtilir. Görüntü Stüdyosu yalnızca önizleme sunar; sanal diske otomatik kayıt yaptığı iddia edilmez. Bu alanların tümü için bağımsız güvenlik ve gerçek cihaz incelemesi yapılmış değildir.

## Yerel görselin sanal diske kaydı

Görüntü Stüdyosu, Nucleus'un deterministik SVG çıktısını kullanıcı isterse `/home/babel/Gorseller` altına gerçek SVG metni olarak kaydeder; farklı adlarla önceki dosyalar korunur. Başarısız kayıt başarı gibi gösterilmez ve önizleme açık kalır. Bulut sağlayıcısı görsellerinin sanal diske kaydı uygulanmamıştır; mevcut indirme davranışı tarayıcı ve sağlayıcıya bağlıdır. Sanal disk tarayıcı verisidir; harici yedek gereklidir ve sekmeler arası denetim atomik değildir.

## Dosyalar'da SVG önizleme

Seçilen SVG, komut çalıştırma izni olmayan sandbox iframe içindeki resim öğesinde önizlenir; dış kaynaklara izin vermeyen bir içerik politikası uygulanır. Bu sınır genel amaçlı SVG temizleyicisi veya bağımsız güvenlik denetimi değildir. İndirilen dosyanın içeriği değiştirilmez: güvenilmeyen SVG başka bir uygulamada açıldığında aktif içerik içerebilir. Dosya indirmesi ve saklama kullanıcı tarayıcısının davranışına bağlıdır.


## HTML önizleme sınırları

Kod Stüdyosu HTML önizlemesi, kullanıcı HTML içeriğinden önce bir CSP ekler ve opak kökenli sandbox iframe kullanır. Dış betik, stil, görsel ve fetch gibi alt kaynaklar engellenir; inline betikler ve stiller ile data/blob görselleri desteklenir. Bu önlem, iframe'in kendini başka bir adrese yönlendirmesini veya tarayıcıyı kilitleyen sonsuz döngüleri güvenilir biçimde engellemez ve kötü niyetli kod için tam izolasyon değildir. Hassas verilerle güvenilmeyen kod çalıştırmayın. Ana uygulama CSP kapsamında değildir; bağımsız güvenlik denetimi yapılmamıştır.


## Disk yazma yarışı: ek kontrol

Bir diskin serileştirilmesi ve doğrulanması uzun sürebilir. Kayıt ve yedek geri yükleme, bu işlemlerden sonra ve depolamaya yazmadan hemen önce kayıtlı veriyi yeniden karşılaştırır; bu arada başka sekme kaydetmişse işlem çakışma olarak reddedilir. Kontrol ile yazma birlikte atomik değildir; gerçek eşzamanlılıkta hâlâ yarış mümkündür ve başka yazılımlar denetime katılmayabilir. Bu nedenle tek sekme kullanın ve harici yedek alın. Test, hazırlık sırasında başka bir yazmayı taklit eder; bütün tarayıcılarda atomiklik kanıtı değildir.


## Dosyalar klavye erişimi

Dosya ve klasör adları klavyeyle odaklanabilir: Boşluk seçim yapar, Enter açar. Klavyeyle klasör açıldığında odak yeni klasör listesinin başına taşınır; satır işlemleri dosya adıyla etiketlenir. Bunlar ilk erişilebilirlik iyileştirmeleridir; ekran okuyucular ve gerçek cihazlarla kapsamlı kullanım testi yapılmamıştır.
