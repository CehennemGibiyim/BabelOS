# Babel Guard on-access koruma: değerlendirme ve doğrulama planı

**Durum: uygulanmadı; etkinleştirme için onaylanmış tasarım değil.** Bu belge, gerçek zamanlı tarama değerlendirmesini tekrarlanabilir hale getirir. Kriterler geçilmeden `clamonacc`, fanotify veya başka bir on-access mekanizması kuruluma eklenmemeli ya da etkinleştirilmemelidir.

## Amaç ve sınırlar

Amaç, kullanıcı dizininde oluşturulan/değiştirilen dosyaları erişim sırasında ClamAV ile kontrol etmenin BabelOS için yeterince güvenilir ve düşük etkili olup olmadığını belirlemektir. Bu, yalnızca bir laboratuvar/CI değerlendirmesidir; taramanın her yolu kapsadığı, kötü amaçlı yazılımı kesin bulduğu veya sistemi koruduğu anlamına gelmez.

İlk değerlendirme kapsamı kullanıcıya ait test VM'si ve açıkça ayrılmış test dizini olmalıdır. Sistem dosyaları, tüm kök dosya sistemi, çıkarılabilir ortamlar, ağ paylaşımları ve üretim kullanıcı verileri varsayılan kapsam dışıdır. Dosya örnekleri çalıştırılmamalı ve herhangi bir üçüncü tarama/telemetri hizmetine gönderilmemelidir. Yalnızca zararsız EICAR test imzası ve sentetik temiz dosyalar kullanılmalıdır.

## Tasarım karar kapıları

Herhangi bir kod veya paket değişikliğinden önce aşağıdakiler yazılı olarak cevaplanmalıdır:

1. **Tehdit modeli:** Hangi kullanıcı eylemleri korunacak? İmza güncel değilse, daemon çalışmıyorsa, tarama zaman aşımına uğrarsa veya imza hatalı pozitif verirse dosya erişimi nasıl davranacak?
2. **Yetki ve sınır:** İzleme kullanıcı alanında mı kalabilir? Root/fanotify yetkisi kaçınılmazsa, hangi dar kapsamlı servis/politika bunu sağlar ve yetki yükseltme yüzeyi nasıl denetlenir?
3. **Güvenli arıza:** Kullanıcıya dosyanın erişime izin verildiği/engellendiği açıkça anlatılmalı. Fail-open ya da fail-closed seçimi kullanım etkisiyle birlikte belirtilmeli; sessizce "korunuyor" durumu gösterilmemeli.
4. **Kapsam ve yarışlar:** Geçici dosya, atomik rename, symlink/hardlink, mmap, hızlı yazma, büyük dosya, silme/taşıma, alt mount, inode yeniden kullanımı ve paralel erişim durumları test edilmelidir. İzleme kapsamı dışında kalan yollar açıkça bildirilmelidir.
5. **Kaynak bütçesi:** CPU, RAM, disk I/O, dosya açma gecikmesi ve tarama kuyruğu ölçülmeli; büyük dosya/çok sayıda dosya için sınırlar ve back-pressure belirlenmelidir.
6. **Güncelleme/servis ömrü:** ClamAV veya imzalar yok/bozuk/eski, daemon yeniden başlıyor ve disk dolu senaryoları ele alınmalıdır. Başlangıçta veritabanı hazır değilken yanlış güven durumu oluşmamalıdır.
7. **Gizlilik ve lisans/tedarik zinciri:** Yalnızca mevcut ClamAV motoru ve resmi imza akışı düşünülür; harici feed, ücretli servis, örnek toplama veya telemetri kapsam dışıdır. Yeni bileşen eklenirse lisans ve kaynak ayrıca incelenmelidir.

Bu kapılardan birine güvenilir cevap verilemiyorsa karar **uygulamamak** olmalıdır.

## Gerekli test planı

### Fonksiyon ve güvenlik

- İzlenen test dizinindeki sentetik temiz dosyanın normal açma/yazma/rename davranışı; aynı testin kapsam dışı dizinde kontrol olarak çalıştırılması.
- EICAR test dosyasının algılanması ve önceden tanımlı fail policy'nin (engelleme veya açık uyarı) tutarlı uygulanması; EICAR dışında gerçek zararlı örnek kullanılmaması.
- Güncel olmayan/olmayan imza veritabanı, tarama hatası, servis kapalı/yeniden başlıyor, timeout, bozuk yanıt ve disk dolu durumları.
- Symlink/hardlink, rename-over, atomik kaydetme, hızlı ardışık yazma, dosya silme, büyük dosya ve çoklu eşzamanlı açma senaryoları.
- Kullanıcı kapsamı dışına çıkış, izin reddi ve mount sınırlarının beklenen biçimde ele alınması.
- Sistem açılışı/kapanışı ve servis çökmesi sırasında yanlış "koruma etkin" durumu oluşmaması.

### Performans ve kararlılık

Aynı VM imajında on-access kapalı/açık karşılaştırması; CPU/RAM tepe ve ortalama değerleri, küçük/büyük dosya gecikmesinin p50/p95'i, toplu dosya işlemi süresi ve tarama kuyruğunun büyümesi kaydedilmelidir. Testler en az boşta kullanım, tipik derleme/uygulama güncellemesi ve çok sayıda küçük dosya içeren sentetik yükte tekrarlanmalıdır. Donanım/VM özellikleri, ClamAV sürümü, imza yaşı ve komutlar rapora eklenmelidir.

### CI/VM kabul koşulları

- Temiz VM kurulumu ve reboot sonrası servisin doğru kapsamla çalıştığını doğrulayan otomatik smoke.
- Servis/daemon/DB yokken kullanıcıya doğru durum gösterildiğini sınayan negatif testler.
- EICAR algılama testi ve test dizini dışındaki dosyaya dokunulmadığının kanıtı.
- Önceden belirlenen, ürün ekibi tarafından onaylanmış kaynak kullanımı ve gecikme eşikleri; eşik yoksa sonuç değerlendirmeye yeterli değildir.
- En az iki farklı temiz VM koşusunda tekrarlanabilir sonuç ve günlüklerde dosya içeriği/kişisel yol sızıntısı olmadığının kontrolü.

## Aşamalı ilerleme

1. **Değerlendirme (şimdi):** Tehdit modeli, kapsam ve ölçüm kriterleri belirlenir; uygulama ve varsayılanlar değişmez.
2. **Laboratuvar prototipi:** Yalnızca disposable test VM'sinde, açık opt-in ve ayrılmış test dizini ile denenir. Üretim ISO/kurulumuna dahil edilmez.
3. **Güvenlik incelemesi:** Fail policy, ayrıcalıklar, kapsam kaçakları, kaynak kullanımı ve log/gizlilik değerlendirilir.
4. **Ürün kararı:** Tüm kabul koşulları geçerse ayrıca onaylı, sınırlı ve kapatılabilir bir özellik tasarlanır. Geçmezse on-access özelliği eklenmez; manuel/indirme taraması mevcut sınırlarıyla sürer.

## Şimdiki karar

Bu depoda on-access/fanotify kurulumu veya etkinleştirmesi yoktur. Gerçek VM ölçümleri ve yukarıdaki tasarım kapıları tamamlanmadığından bu belge bir uygulama/koruma iddiası değildir. Güncel davranış ve bilinen sınırlar için [Babel Guard belgelerine](BABEL-GUARD.md) bakın.
