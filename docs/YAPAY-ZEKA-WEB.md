# Web yayını ve yapay zekâ

## GitHub Pages

Depo yöneticisi **Settings → Pages → Build and deployment → Source: GitHub Actions** seçmelidir. Değişiklikler main dalına alındığında Pages iş akışı derleme, tip kontrolü ve testlerden sonra yayınlar. Beklenen adres `https://cehennemgibiyim.github.io/BabelOS/` (GitHub'ın Pages ayarlarında gösterdiği adres esas alınır). PR'lar sadece derlenir ve test edilir, yayın yapmaz. Actions sekmesinde iş akışı ve Pages ortamı incelenebilir. GitHub Pages bir statik web barındırma hizmetidir; sunucu tarafında Ollama veya bir OS çekirdeği çalıştırmaz.

## Ücretsiz ve yerel kullanım

- **Nucleus** tarayıcı içinde deterministik, sınırlı bir yardımcıdır; üretken dil modeli değildir, hesap gerektirmez.
- **Ollama** kullanıcının kendi bilgisayarında çalıştırdığı modelleri kullanabilir. Yazılım/model lisansını ve donanım gereksinimlerini model bazında kontrol edin; modelin indirilmesi internet ve disk alanı gerektirir. Çalıştırma için bulut aboneliği gerekmez, ancak donanım/elektrik maliyeti vardır.
- **Puter ve OpenAI uyumlu uç noktalar** isteğe bağlıdır; hesap, ücret, model erişimi, CORS ve kotalar sağlayıcıya göre değişir. Ücretsiz katmanların sürekliliği veya sınırsız kullanımı garanti edilmez. Arena.ai için burada uygulanmış bir API entegrasyonu yoktur.

### Ollama ile başlama

1. Ollama'yı kendi bilgisayarınıza resmi kaynağından kurun. Donanımınıza ve lisans koşullarınıza uygun bir model indirin; örneğin `ollama pull llama3.2`.
2. Ollama servisinin çalıştığından emin olun. GitHub Pages farklı bir origin olduğu için Ollama'nın `OLLAMA_ORIGINS` ayarında Pages'in **tam origin** değerine (ör. `https://cehennemgibiyim.github.io`, yol olmadan) izin verip servisi yeniden başlatmak gerekebilir. Ayarın servis olarak çalışan Ollama'ya nasıl uygulanacağı platforma göre değişir; Ollama belgelerine bakın. `*` kullanmayın ve servisi genel ağa açmayın.
3. BabelOS'ta **Ayarlar → Yapay zeka → Ollama**, adres `http://localhost:11434` ve indirdiğiniz modelin adını seçin; bağlantıyı test edin. Bu adres web sunucusunu değil, **tarayıcıyı kullanan kişinin cihazını** ifade eder. Mobil cihazda ayrıca kendi cihazında veya güvenli şekilde erişilebilen bir sunucuda Ollama gerekir.
4. Tarayıcının güvenli bağlam, yerel ağ ve CORS politikaları bağlantıyı engelleyebilir; izin vermek bağlantının her tarayıcıda çalışacağını garanti etmez. Bağlantı başarısızsa ayarlar hata gösterir ve Nucleus'a döner; Nucleus gerçek modelin yerine geçmez.

API anahtarı yalnızca açık sekmenin belleğinde tutulur, kalıcı depoya yazılmaz; sayfayı yenileyince yeniden girilir. Daha önce saklanmış anahtar, ayarlar yüklendiğinde kalıcı depodan temizlenir. Bu, aynı sayfada çalışan kötü amaçlı kodlara veya tarayıcı eklentilerine karşı bir gizlilik garantisi değildir. Sağlayıcı seçmeden önce verilerin hangi tarafa gönderildiğini kontrol edin.

## Sıradaki adımlar

Pages yayını ve tarayıcı matrisi doğrulaması → sandbox ve veri güvenliği → gerçek cihazlarda yerel model bağlantı testleri → sanal makinede tekrarlanabilir Linux ISO ve kurulum testi. Tüm işletim sistemlerinin yerel uygulamalarını çalıştırmak ayrı uyumluluk katmanları gerektirir ve bu depoda henüz uygulanmış değildir.


### Sunucuda yüklü modelleri seçme

Ayarlar → Yapay zeka → Ollama (sunucu) → **Sunucudaki modelleri listele** düğmesi, seçili adresin `/api/tags` uç noktasına kullanıcı isteğiyle sorgu yapar; indirme veya model çalıştırma başlatmaz. Seçilen ad ayarlara yazılır. Listenin gelmesi modelin yerel, çevrimdışı, lisanslı veya cihazınıza uygun olduğunu doğrulamaz; uzaktaki sunucu ve bulut modelleri de listelenebilir. Bağlantı kontrolü ayarlar açıldığında ayrıca yapılır. Gerçek Ollama ile doğrulama hâlâ gereklidir; model keşfi testlerinde sahte sunucu yanıtı kullanılmıştır.

Daha geniş platform, VM ve ürün planı: [Çok platformlu ürün ve yerel AI stratejisi](PLATFORM-VE-YEREL-AI-STRATEJISI.md).
