# BabelOS: Windows-style open-source desktop product roadmap

## Product direction

BabelOS'un hedefi Linux tabanını ve açık kaynak bileşenleri korurken, bilgisayarı Windows 11 kullanmış kişilerin alışık olduğu masaüstü, ayarlar, dosyalar, uygulama kurma ve sağ tık/klavye davranışlarıyla kullanabilmesini sağlamaktır. Bu hedef yalnızca duvar kâğıdı veya tema değildir: her kullanıcı işleminin tutarlı arayüzü, gerçek bir sistem arka ucu, güvenli izin sınırı ve doğrulanmış sonucu olmalıdır.

Windows markası, kaynak kodu, özel ikonları veya lisanssız tema paketleri kopyalanmaz. Fluent/Windows 11 etkileşim kalıplarından esinlenen, BabelOS'a ait ve açık lisanslı bir görünüm/ikon kütüphanesi geliştirilir. `vsthemes.org` veya benzeri sitelerden içerik otomatik alınmaz; her paket için kaynak, lisans, güvenlik ve dağıtım izni incelenmeden kullanılmaz.

## Tamamlandı sayılma kuralı

Bir menü veya düğme tek başına bir özelliğin tamamlandığı anlamına gelmez. Her işlev şu zincirin tümü geçmeden tamamlanmış sayılmaz:

1. Beklenen Windows-benzeri kullanıcı akışı ve klavye/sağ tık davranışı.
2. Gerçek Linux servis/cihaz/uygulama arka ucuna bağlantı; demo/simülasyon varsa açıkça işaretlenmesi.
3. Yetki, hata, çevrimdışı durum ve geri alma davranışları.
4. Birim testleri ve mümkün olan yerde VM/cihaz smoke testi.
5. Ayarlar/yardım metninde durumun dürüstçe gösterilmesi.

## Ürün iş akışları ve kabul ölçütleri

### A. Masaüstü ve kabuk

- Windows 11 benzeri görev çubuğu, Başlat, arama, hızlı ayarlar/eylem merkezi, bildirim alanı, pencere önizlemeleri ve çoklu masaüstü.
- Pencere taşıma, boyutlandırma, küçültme, tam ekran, kenara yaslama/snap ve klavye kısayolları.
- [x] Masaüstü uygulama kısayollarında sağ tık → Özellikler; kısayol adını değiştirme ve paketlenmiş ikon seçimi.
- [x] Uygulama kısayolunu masaüstünden gizleme ve Ayarlar → Görünüm’den geri gösterme; uygulamayı kaldırmaz.
- [ ] Gerçek dosya hedefleri için özellikler ve host dosya izinleri.
- Tutarlı Fluent-esintili BabelOS tasarım sistemi; erişilebilir kontrast, klavye erişimi, RTL ve reduced-motion desteği.

### B. Dosya Gezgini ve depolama

- “Bu Bilgisayar” görünümü: gerçek disk/bölüm, bağlama noktası, boş/toplam alan ve çıkarılabilir aygıt bilgisi.
- Gezinme bölmesi, adres yolu, liste/ızgara, sıralama, arama, çoklu seçim, kopyala/kes/yapıştır, yeniden adlandırma, silme/geri dönüşüm kutusu ve özellikler.
- Sağ tık menüleri ve sürücü bağlamına uygun işlemler.
- Disk temizleme önce kategori/öngörülen alanı gösterir; geçici dosya temizliği geri alınabilir veya açık onaylıdır; kullanıcı belgesi/sistem dosyası asla sessizce silinmez.
- Yetki isteyen disk/format/bağlama işlemleri ayrıcalıklı, allowlist'li servis üzerinden ve açık onayla yürütülür.

### C. Ayarlar ve cihazlar

- Tek bir Windows Settings benzeri gezinme: Sistem (ekran, ses, bildirim, güç, depolama, çoklu görev), Bluetooth/aygıtlar/yazıcılar, Ağ, Kişiselleştirme, Uygulamalar, Hesaplar, Saat-dil, Oyun, Erişilebilirlik, Gizlilik-güvenlik, Güncelleme ve Hakkında.
- Her seçenek gerçek Linux capability'sine bağlanır. Sürücü/cihaz desteklemiyorsa nedeni ve sonraki adım gösterilir; görünürde çalışan sahte toggle olmaz.
- Wi-Fi, Ethernet, VPN, Bluetooth, ses aygıtı, ekran, güç, yazıcı ve depolama durumları UI ve servis arasında test edilir.

### D. Uygulamalar, mağazalar ve uyumluluk

- Uygulama kataloğu kaynakları ve kurulum geçmişi tek arayüzde; kaynağın adı, geliştirici, lisans, imza ve kaldırma/geri alma bilgisi görünür.
- Öncelik imzalı resmi Linux depoları ve incelenmiş Flatpak/Flathub kaynakları; Android için açık kaynak ve doğrulanmış dağıtım yolları (ör. F-Droid) önce gelir.
- Play Store Google Play Services, Google lisans/cihaz sertifikasyonu ve özel servisler gerektirebilir; açık kaynak bir sistemde her Play Store uygulamasını garanti etme iddiası yoktur. Microsoft Store da Windows'a özgü servis/uygulamalar gerektirir; tek API ile tüm Store yazılımları Linux'ta çalışır denmez.
- Windows `.exe`/`.msi`, Android APK, Linux paketleri ve web uygulamaları ayrı çalışma zamanlarıdır. Her biçim için desteklenen, kısıtlanan ve test edilen davranış açıkça listelenir. Wine güvenlik kapısı ayrıca onaylanana kadar kapalıdır.

### E. İki terminal deneyimi

- **Linux terminali:** Bash/Zsh gibi seçilen gerçek kullanıcı kabuğu, profil/çalışma dizini, sekme, bölme, geçmiş, kopyala/yapıştır, profil ayarı.
- **PowerShell terminali:** PowerShell 7 (`pwsh`) açık kaynak çalışma zamanı kurulabilirliği/lisansı/depo kaynağı doğrulandıktan sonra ikinci profil olarak sunulur. Kurulu değilse gerçek PowerShell varmış gibi davranılmaz; kurulum kaynağı ve desteklenen komut sınırı açıklanır.
- İki profil de terminal emülatöründe sekme/bölme kullanır; kabuk komutları farklı olduğu için terminal profilleri net etiketlenir. İleride ek kabuklar profil olarak eklenebilir.

### F. Tema ve ikon sistemi

- BabelOS'a ait statik ve isteğe bağlı hareketli ikon paketleri; kaynak/lisans manifesti ve görünür paket seçici.
- Uygulama kısayoluna sağ tık → Özellikler/İkonu değiştir → hazır paketlerden seçim, önizleme, varsayılana dön ve kalıcılık.
- Hareketli GIF/APNG ikonlar performans, pil ve reduced-motion ayarına uyar; sistem uygulama davranışını ikon animasyonuna bağlamaz.

## Uygulama sırası

1. **Envanter ve gerçeklik denetimi:** Her mevcut uygulama/ayar/menu için UI → store → Linux servisi/komutu → test haritası çıkar. Simüle edilen ve gerçek işlemler ayrılır.
2. **Kabuk ve tasarım sistemi:** Tek tip Windows-benzeri görev çubuğu/Başlat/arama/hızlı ayarlar; görsel ve erişilebilirlik regresyon testleri.
3. **Dosya Gezgini ve Bu Bilgisayar:** Gerçek depolama envanteri, sürücü sağ tık menüsü, güvenli temizlik önizlemesi ve geri alma.
4. **Sistem ayarları:** Network, device, display, sound, power, storage, printers, accounts ve updates; her biri gerçek backend ve test ile.
5. **İki terminal ve süreçler:** Linux shell + PowerShell 7 profilleri, çoklu sekme/bölme, süreç iptal ve izin sınırları.
6. **Mağaza/uyumluluk:** Paket kaynaklarını/Runtime'ları güvenli ve şeffaf şekilde genişletme; sertifika/izin gerektiren platformlar için açık sınırlamalar.
7. **Kısayol, ikon/tema ve kişiselleştirme:** Lisanslı paketler, sağ tık ikon seçimi, reduced-motion.
8. **Uçtan uca kabul:** Temiz VM kurulumunda ağ/aygıt/uygulama/mağaza/dosya/terminal akışları, performans, güvenlik ve erişilebilirlik matrisi.

Her iş akışı CI/VM'de doğrulanmadan “tamamlandı” olarak işaretlenmez. Bu plan, mevcut tüm parçaların zaten uygulandığını iddia etmez; yeni kapsamın tek ve kalıcı ürün tanımıdır.

## İlerleme kaydı

- [x] Yerel Babel daemon üzerinden gerçek disk/bölüm envanteri (salt okunur); web demosunda örnek sürücüler açıkça etiketleniyor. Bu hâlâ bağlama/çıkarma veya host dosyalarında gezinme sağlamaz.
- [x] Koyu/açık/sistem teması, duvar kâğıdı, animasyon denetimi, vurgu rengi, Başlat hizası, çalışma alanı ve Dock sol/orta hizası; görev çubuğu otomatik gizleme ve klavye/işaretçiyle erişim.
- [x] Masaüstü simgesi otomatik düzenleme/a'dan z'ye sıralama tercihi kalıcı; otomatik düzenleme kapalıyken sürükle-bırak ile elle sıralama.
- [x] Ayarlardan ve masaüstü kısayolu → Özellikler akışından uygulama başına, yalnızca BabelOS ile paketlenmiş ikonlar arasından kalıcı görsel eşleme; Fabrika için ayrı ikon.
- [~] Pencere snap: sürükleyerek kenarlara yarım ekran/üst-alt köşelere çeyrek ekran, Meta+ok ile sol/sağ yarım ve yukarı büyütme; gelişmiş snap düzenleri, sağ tık özellikleri, tray/quick settings/donanım hâlâ eksik.
- [ ] Windows kabuğunun tamamı (pencere/desktop sağ tık özellikleri, tray/quick settings/donanım ve gelişmiş snap düzenleri).
- [~] Electron'da kullanıcı seçimiyle verilen geçici izinle klasör listeleme, 1 MiB metin ve imza doğrulamalı PNG/JPEG/GIF/WebP önizleme (5 MiB sınır), klasör oluşturma, öğe özelliklerini görüntüleme, yeniden adlandırma, dosya kopyalama/taşıma ve seçili klasör ağacındaki kalıcı `.babelos-recycle` alanına taşıma/geri yükleme ve açık onaylı boşaltma; token kapatmada iptal edilir, symlink/yol aşımı reddedilir. Web demosunda kapalı. Bu, Windows tarzı genel çöp kutusu entegrasyonu değildir. UDisks/polkit aracılığıyla kullanıcı onaylı mount/unmount eklendi; başarılı mount, Electron klasör seçicisini mountpoint başlangıç konumunda açar. UDisks yoksa veya yetki reddedilirse hata görünür. Bu, mount noktalarını sürekli gezinti ağacına bağlamaz. PDF önizleme, gerçek bölüm içeriği gezinmesi, bölüm güvenliği/formatlama ve genel ayrıcalıklı disk akışları hâlâ eksik.
- [ ] Gerçek cihaz yönetimi ve desteklenebilir yetenek bazlı sistem ayarları; Dynamic Lighting/RGB henüz yok.
- [ ] Gerçek Linux PTY ve PowerShell 7 profilleri; mevcut Babel terminali bu çalışma zamanı değildir.
- [ ] Lisans ve güvenlik incelemeli dış tema/ikon paketleri ile kısayol özelliklerinden ikon yükleme.
- [ ] Temiz VM'de bütün ürün akışlarının uçtan uca doğrulanması.

Bir kutu yalnızca belirtilen dar kapsam ve doğrulama kanıtı için işaretlidir; tüm Windows benzeri ürün hedefinin tamamlandığı anlamına gelmez.

## Bu turda bilinen başlangıç durumu

Repo'da pencere masaüstü, Başlat, sanal dosya alanı, temel Ayarlar/Denetim Masası, sanal terminal ve mağaza/uygulama/runtime bileşenleri var. Bunlar tek başlarına Windows 11 düzeyinde gerçek sistem entegrasyonu veya uygulama uyumluluğu kanıtı değildir. Özellikle dosya alanı mevcut haliyle Linux bölüm/aygıt yöneticisinin yerine geçmez; sanal terminal sistem Bash/PowerShell oturumu değildir; Android/Windows mağaza uygulamalarının tamamı için çalışma garantisi yoktur. İlk repo envanteri [burada](BABELOS-FEATURE-AUDIT.md) tutulur ve ilerleme geldikçe güncellenir.
