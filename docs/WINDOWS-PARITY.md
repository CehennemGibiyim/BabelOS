# BabelOS ↔ Windows karşılaştırması

BabelOS'un Windows'a göre durumunu dürüstçe gösteren eşleşme tablosu.
Durumlar: **Var** (çalışıyor) · **Kısmi** (sınırlı ya da yalnız bir yüzeyde) ·
**Yok** (yok; ilgili yol haritası maddesine bak).

Temel (v0.12.0): BabelOS, ISO'da Arch tabanlı tam bir işletim sistemidir
(Hyprland masaüstü, NetworkManager, nftables, OpenSSH, Samba, ClamAV,
PipeWire, Bluetooth) ve üzerinde yerel yapay zekâ katmanı çalışır:
`babeld` kullanıcısı servisi (127.0.0.1:1777) → Ollama (yerel, ücretsiz),
OpenAI-uyumlu uç noktalar, Puter ve çevrimdışı Nucleus geri dönüşü.
Yani ISO "yalnız yapay zekâ" değil; **işletim sistemi + ona entegre
yapay zekâ**tır. Masaüstü deneyimi ISO'da Hyprland + Chromium içinde
BabelOS web kabuğudur.

## Masaüstü kabuk

| Windows özelliği | BabelOS | Not |
|---|---|---|
| Başlat menüsü ve arama | Kısmi | Arama indeksi uygulamalar + sanal disk dosyaları + Denetim Masası sekmelerini kapsar (Başlat menüsü ve spotlight, Ctrl+Space); dosya sonuçlarının üst dizini ipucu olarak gösterilir. Ayar sekmeleri `devices`/`events` derin bağlantılarıyla açılır. İndeks sanal diski tarar (en fazla 400 girdi); ek olarak babeld üzerinden ev dizini altında sınırlı gerçek host dosya araması yapılır (belirteç kapılı, gizli dizinler atlanır, derinlik ve sonuç sayısı sınırlı) — "Ana bilgisayar" rozetli sonuçlar Dosyalar'ın host görünümünü açar, web demosunda host araması yoktur; menüde son kullanılan uygulamalar bölümü var (tıklayınca açar ya da açık pencereye odaklar) ve aynı sütunda dock atlama listeleriyle ortak kayıttan beslenen son kullanılan dosyalar/klasörler/adresler bölümü var (tıklayınca hedef yeni pencerede açılır, klavye gezinmesine dahildir); uygulamalara sağ tıklayarak Başlat'a sabitleme/kaldırma (liste kalıcı); özgün "Babel Çekirdeği" paneli: ortalı cam panel, marka başlığı, yan sütunda son kullanılanlar (dar ekranda alta geçer), konum seçici yok — panel hep ortalı; ok tuşlarıyla/Home/End ile klavye gezinmesi, Enter açar (fare üzerine gelince odak oraya taşınır); sabit karolar sürüklenerek sıralanabilir (kalıcı); karoyu masaüstüne bırakmak masaüstü simgesi oluşturur (eklenen simge sağ tıkla kaldırılabilir, varsayılanlar Ayarlar'dan gizlenir; otomatik düzenleme kapalıyken eklenen simgeler varsayılanlarla karışık sürüklenerek sıralanır, sıra kalıcıdır); uygulamalara sağ tıklayarak Babel barına da sabitleme/kaldırma (Çekirdek ve bar menülerinden, kalıcı) |
| İlk açılış sihirbazı (OOBE) | Kısmi | Açılış akışında (BIOS → dil → sihirbaz → boot → oturum) kullanıcı adı + yapay zekâ sağlayıcı/model seçimi; atlanabilir, bitince tekrar gösterilmez, mevcut kurulumlar yükseltmede zorlanmaz. API anahtarı sihirbazda istenmez, model indirme yapılmaz. Web demosu doğrudan masaüstünden açılır; ISO/Chromium file:// kabuğu taze kurulumda açılış akışından başlar |
| Görev çubuğu / sistem tepsisi | Kısmi | "Babel barı" (hap formlu, degrade B küresi düğmeli özgün alt çubuk; Windows görev çubuğu düzeni ve köşe Başlat düğmesi kaldırıldı, sağ tıklayarak bar'a sabitleme ve sürükleyerek sıralama destekli; simge sağ tık menüsünde uygulama bazlı atlama listesi — Dosyalar standart yerleri + sık kullanılan klasörler, Terminal/Tarayıcı yeni pencere, Denetim Masası ve Ayarlar hızlı sekmeleri, Görev Yöneticisi başlangıç paneli, El Kitabı turu, Yazar yeni belgesi, Kod Stüdyosu örnek dosyası — ögeler hedefi yeni pencerede açar; ayrıca menüde uygulama bazlı **son kullanılanlar** bölümü var: Dosyalar'ın son gezilen klasörleri, Kod/Yazar'ın son açılan belgeleri, Tarayıcı'nın son adresleri — uygulama başına en fazla 5 kayıt, kalıcı) + sistem tepsisi kümesi var: babeld durum noktası (sağlık yoklaması), pil, bağlantı ve saat göstergeleri; ^ düğmesi ayrıntı baloncuğunu (babeld/saat/pil/ağ) açar; zil düğmesi bildirim merkezini açar — rozet okunmamış sayısını gösterir ve merkez açılınca sıfırlanır (satırlar okundu durumuna göre vurgulanır), tek tek kaldırma ve tümünü temizleme destekli; sessiz modda (Rahatsız etmeyin) balkon bildirimleri çıkmaz ama kayıtlar tutulmaya devam eder ve zil işareti değişir; ayrıca Denetim Masası → Görünüm’den sessiz saat aralığı (örn. 22:00–07:00, gece yarısını aşabilir) tanımlanabilir — aralık içinde zil kendiliğinden sessiz durumuna geçer; saate tıklamak ay takvimini açar (bugün vurgulu, önceki/sonraki ay ve gün seçimi, başlığa tıklamak bugüne döner; Ay/Hafta görünüm geçişi var (hafta gezinmesi oklarla, başlık tarih aralığını gösterir); Yıl görünümü (12 mini ay, güne tıklamak ay görünümüne döner) var; seçili gün tam tarihiyle gösterilir, ok tuşları/Home/End/Sayfa tuşlarıyla gezilir ve odak seçili güne taşınır; hafta başı ve ay/gün adları dile göre; baloncukta ayrıca seçili şehirlerin dünya saati (gün sınırı aşılmışsa “yarın”/“dün” etiketiyle) listelenir; şehirler Denetim Masası → Görünüm’den seçilir; baloncukta geri sayım sayacı (1/5/10/15 dk hazır çipleriyle) + kronometre (tur süreleriyle) var (geri sayım bitince bildirim çıkar)) |
| Pencere tutturma (snap) | Kısmi | Kenar/köşe sürükleme, Meta+Ok kısayolları, büyüüt düğmesi üzerinde düzenler menüsü (yarı, üçte bir, çeyrek) ve yarım/üçte bir yerleşimlerinde Snap Assist var; çakışmayan tutturulmuş pencereler sürüklemede grup hâlinde taşınır (web kabuk). Native Hyprland tarafı pencere yöneticisinin kendi kurallarına tabidir |
| Sanal masaüstleri | Kısmi | Hyprland çalışma alanları native tarafta var; web kabukta çoklu masaüstü + "Masaüstüne genel bakış" paneli (dock düğmesi ya da Super+Tab) var: kartlarda pencerelerin canlı DOM küçük resimleri ölçekli gösterilir (iframe/webview/video/canvas yer tutucuyla değişir), tıklayla ya da ok tuşları + Enter ile masaüstü geçişi/pencere odağı yapılır; pencere çipleri kartlar arasında sürüklenerek başka masaüstüne taşınabilir; panelden + düğmesiyle yeni masaüstü eklenebilir (en fazla 4); panelde yazarak pencere aranabilir, Enter ilk eşleşmeyi açar; Alt+Tab basılı tutularak pencereler arasında hızlı geçiş yapılır (Tab ile seçim gezdirir, panel canlı küçük resimler gösterir; Alt bırakınca geçiş, Escape iptal); boş masaüstleri panelden kaldırılabilir; kart başlığına çift tıklayarak masaüstü yeniden adlandırılabilir (dock göstergesinde sayı yerine isim etiketiyle — dar ekranda sayıya döner — ve geçiş panelinde görünür); Super+1..4 doğrudan masaüstü seçer (Super+Shift+1..4 en üst pencereyi taşır); dock simgesi üzerine gelince canlı pencere önizlemesi gösterilir, satıra tıklamak pencereye geçirir |
| Klavye kısayolları | Var | Super+/ kısayol yardımcısı paneli (Pencereler/Masaüstleri/Sistem grupları); Super+Ok tutturma, Alt+Tab geçişi, Super+Tab genel bakış, Super+1..4 masaüstleri, Ctrl/Cmd+K arama, Ctrl+Alt+T uçbirim, Ctrl+Shift+S ekran görüntüsü, Super+D masaüstünü göster |
| Sağ tık bağlam menüleri | Kısmi | Sistem geneli yüzeylerin çoğu kapsanıyor: masaüstü arka planı (görünüm/sıralama, yeni klasör/dosya, pano yapıştır), masaüstü kısayolu (Aç, Özellikler, kurulu uygulamada Kaldır); boş alanda sürükleyerek (rubber-band) simgeler toplu seçilebilir, Ctrl/Cmd+tık seçimi değiştirir; seçili ek simgeler bağlam menüsünden toplu kaldırılabilir; ok tuşları/Home/End simgeler arasında klavye odağını taşır, Enter açar, dock simgesi (Aç, pencereyi kapat) ve pencere başlık çubuğu sistem menüsü (küçült/büyüt/kapat), Terminal içerik alanı (Kopyala/Tümünü seç/Yapıştır/Temizle; kopyalama OS panosuna da yazılır; tamamlama düğmesiyle komut ve dosya yolu tamamlama; geçmiş gezintisinde yazılmakta olan taslak korunur). sistem tepsisi göstergelerinin (babeld durumu, pil, ağ, saat) kendi sağ tık menüleri var — durum satırı + ilgili ayara giden öğeler (saatte saat göstergesini gizleme, babeld'de sağlık yoklamasını yenileme); uygulama içerik alanları kendi menülerine sahip olmadıkça tarayıcının varsayılan menüsüne düşer |

## Dosyalar ve disk

| Windows özelliği | BabelOS | Not |
|---|---|---|
| Dosya Gezgini | Var | Dosyalar uygulaması: sanal disk + host depolama, geri dönüşüm kutusu, özellikler, kenar çubuğunda sık kullanılan klasörler (sağ tıkla ekle/kaldır, kalıcı); ad/tür/tarih/boyut (klasörde alt ağaç toplamı) sıralaması + klasör içi ad araması (aksan duyarsız); bağlam menüsünden seçili öğe(ler)in yolu OS panosuna kopyalanabilir |
| Sürücü harfleri / ağ konumları | Yok | Samba sunucusu var; istemci tarafı ağ sürücüsü yol haritasında (LAN) |
| Disk Yönetimi (bölüm oluşturma) | Kısmi | Bağlama/ayırma var (Dosyalar + Aygıt Yöneticisi, UDisks üzerinden; yalnız çıkarılabilir medya ayrılabilir, sistem bölümleri korunur); bölüm oluşturma/silme/biçimlendirme bilerek yok — yıkıcı işlemler ayrı onaylı kapsam |
| Host PDF önizleme | Kısmi | Electron kabuğunda seçili klasördeki PDF'ler (25 MiB sınırı, `%PDF-` imzası zorunlu) yerleşik PDF görüntüleyicide sayfa sayfa açılır; sanal diske kayıtlı PDF verisi de aynı yüzeyle önizlenir, web demosunda ana bilgisayar klasörü yoktur |

## Sistem araçları

| Windows özelliği | BabelOS | Not |
|---|---|---|
| Ayarlar / Denetim Masası | Var | Settings + ControlPanel uygulamaları; Görünüm'de duvar kağıdı slayt gösterisi aralığı (kapalı/1/5/15 dk/1 sa, kalıcı); Ayarlar'da panel/alan araması (aksan duyarsız eşleşme, sonuç tıklayınca ilgili panele kaydırıp vurgular) |
| Görev Yöneticisi | Kısmi | Monitor: web demosunda kabuk süreçleri (örnek CPU/RAM); native/ISO'da babeld üzerinden gerçek ana bilgisayar süreçleri (PID/ad/kullanıcı/CPU%/RAM/durum, 3 sn yenileme) ve onaylı "Sonlandır" (SIGTERM — init, babeld ve üst süreçleri sunucuda korunur; yetki/koruma hataları satır içi gösterilir); Monitor'da CPU/bellek canlı performans geçmişi grafiği var (yerelde babeld sistem toplamlarıyla — /proc/stat + /proc/meminfo, web demosunda "örnek veri" rozetiyle); başlangıç uygulamaları bölümü ~/.config/autostart kayıtlarını listeler ve etkinleştirme/devre dışı bırakmayı destekler (web demosunda yok); süreç tablosu (kabuk + ana bilgisayar) ad/tür/PID ile aksan duyarsız aranabilir, eşleşme yoksa boş durum gösterilir; sütun başlıklarına tıklayarak PID/ad/CPU/RAM sıralaması yapılabilir (yön ve aktif sütun oku gösterilir) |
| Aygıt Yöneticisi | Var | Denetim Masası'nda Aygıt Yöneticisi sekmesi: babeld donanım envanteri (PCI/USB/depolama/ağ/ses/Bluetooth/girdi) + tarayıcı aygıtları (kamera/mikrofon/kumanda/USB/HID); salt-okunur listeleme, durum değiştirmez |
| Sistem Bilgisi (msinfo32) | Var | `babel-hwreport` + ControlPanel sistem paneli |
| Olay Görüntüleyicisi | Var | Denetim Masası → Olay Görüntüleyicisi: babeld üzerinden systemd journal olayları (seviye çipleri + birim/ileti araması, en yeni üstte, salt-okunur); web demosunda dürüstçe "kullanılamaz" gösterilir, uydurma kayıt üretilmez |
| Sorun giderme sihirbazları | Kısmi | Yeni: Asistan'da "Sistemi tanıla", uçbirimde `diagnose`, ISO'da `babel --diagnose` / `babel-diagnose`. Salt-okunur ölçüm → yapay zekâ adım adım çözüm önerir; komutları **çalıştırmaz** (kullanıcı onaylar) |

## Donanım, sürücü, çevre birimleri

| Windows özelliği | BabelOS | Not |
|---|---|---|
| Sürücü kurulumu/güncelleme | Kısmi | Kurulumda `--nvidia` seçimi; otomatik sürücü güncelleme yok |
| Bluetooth / ses ayarları | Kısmi | Denetim Masası'nda Bluetooth ve Ses sekmeleri: babeld üzerinden denetleyici durumu/gücü, kayıtlı aygıtlar (bağlan/bağlantıyı kes) + pactl ile çıkış/giriş aygıtları, ses düzeyi, sessiz ve varsayılan seçimi (sabit komutlar, üyelik denetimli). Web Bluetooth eşleştirme düğmesi tarayıcı tarafında kalır; eşleştirme (pairing) ve keşif taraması bilerek yok — kullanıcı onayı gerektiren akış bir eşleştirme ajanını (agent) ister. Web demosunda dürüst yok notu gösterilir |
| Yazıcı paylaşımı | Yok | Samba dosya paylaşımı var; CUPS yazıcı köprüsü talebe bağlı yol haritasında |

## Uygulama ekosistemi

| Windows özelliği | BabelOS | Not |
|---|---|---|
| Microsoft Store (native) | Yok | Bilerek yok; web karşılığı Mağaza uygulaması + Flatpak yöneticisi var. Native akış, platform kuralları ve çalışma zamanı hazır olmadan iddia edilmez |
| .exe/.msi çalıştırma | Yok (fail-closed) | Wine MVP-3c güvenlik kapısı NO-GO; bağımsız inceleme geçilene dek kapalı |
| Android APK çalıştırma | Yok | Waydroid önkoşulları (binder/PSI çekirdek) bekliyor |
| Web uygulamaları (PWA/Chrome) | Var | Chrome Web Store köprüsü + web uygulaması başlatma; yerleşik Tarayıcı'da kalıcı yer işaretleri (yıldız + çip çubuğu) var |
| Hesap Makinesi | Var | Hesap Makinesi uygulaması: dört işlem öncelikli güvenli değerlendirici (eval yok), yüzde ve işaret değiştirme, canlı sonuç önizlemesi, klavye desteği, işlem geçmişi şeridi (son 20 kayıt, kalıcı; tıklayınca sonucu geri yükler); MC/MR/M+/M− bellek düğmeleri de var (kalıcı, doluyken “M” göstergesi) |
| Hava Durumu | Var | Open-Meteo tabanlı Hava Durumu uygulaması: güncel koşullar, 6 günlük tahmin, 24 saatlik sıcaklık şeridi, °C/°F birim düğmesi |
| Takvim | Var | Bağımsız Takvim uygulaması: ay/hafta/yıl görünümü ve klavye gezinmesi; saat baloncuğundaki takvimle aynı çekirdeği paylaşır (dünya saati ve sayaç yalnız baloncukta) |
| Saat | Var | Bağımsız Saat uygulaması: canlı yerel saat (12/24 saat ayarına saygılı), seçili şehirlerin dünya saatleri, geri sayım (hazır çipler) ve kronometre; saat baloncuğundaki bileşenlerin aynısı |

## Güvenlik

| Windows özelliği | BabelOS | Not |
|---|---|---|
| Antivirüs | Var | ClamAV tabanlı Babel Guard + karantina + günlük imza güncelleme |
| Firewall | Var | nftables, gelen bağlantılar varsayılan olarak kapalı |
| UAC benzeri yetki istemi | Kısmi | polkit var; canlı ortamda şifresiz sudo yalnız canlı oturumda |
| Disk şifreleme (BitLocker) | Yok | Henüz yok |
| SmartScreen benzeri itibar denetimi | Yok | Bilinmeyen ikili çalıştırma zaten kapalı (Wine fail-closed) |

## Güncelleme, hesap, oyun

| Windows özelliği | BabelOS | Not |
|---|---|---|
| Windows Update | Kısmi | `babelos-update` Arch paketlerini günceller; `babelos-update.timer` systemd zamanlayıcısı (sıklığı Ayarlar'dan 6 saatte bir/günlük/haftalık/kapalı seçilebilir) `checkupdates` ile denetler ve sonucu Ayarlar → Güncelleştirme'de gösterir; bekleyen paketlerde masaüstü bildirimi çıkar (her yeni denetimde bir kez); otomatik kurulum yok, kurulum elle/onaylı |
| Hesap ile oturum (Microsoft hesabı) | Yok | Yerel `babel` kullanıcısı; web kabuk parola istemez |
| Xbox Game Bar / oyun platformu | Kısmi | WasmArcade + WASM oyunlar, Solitaire, 2048 (geri almalı) ve Mayın Tarlası (iki zorluk, ilk tıklama güvenli); native oyunlar Wine kapısına bağlı |
| Medya oynatıcı | Var | Media uygulaması (görüntü slayt gösterisi + ses/video kuyruğu: birleşik oynatıcıda önceki/sonraki ve parça bitince sonrakine otomatik geçiş ve görüntüleyici ok tuşu gezinmesi ile karıştırma modu (ileri geçişte farklı öğe) dahil) + PipeWire ses yığını |

## Yapay zekâ entegrasyonu

| Windows özelliği | BabelOS | Not |
|---|---|---|
| Copilot benzeri asistan | Var | Babel Asistan: Ollama (yerel/ücretsiz/çevrimdışı), OpenAI-uyumlu, Puter, Nucleus geri dönüşü; sesli konuşma modu; “Yeni konuşma” ile transkript ve paylaşılan AI geçmişi temizlenebilir |
| Sisteme gömülü AI sorun giderme | Kısmi | `diagnose` akışı gerçek sistem durumunu (servisler, disk, günlük, Ollama) yapay zekâya verir; onarımı kullanıcı onayıyla terminalde yapar. Otomatik kendi kendine onarım **yok** — güvenlik gereği komut çalıştırma kapalı |
| Ekran görüntüleriyle sorun bildirimi | Kısmi | ControlPanel ekran görüntüsü + tanılama raporu dışa aktarılabilir |

## Öncelik sırası

- **P0 (güvenlik/doğruluk):** Wine güvenlik kapısı (MVP-3c NO-GO maddeleri),
  tanılama verisinde sır sızıntısı olmaması, simülasyonun gerçekmiş gibi
  sunulmaması.
- **P1 (günlük kullanılabilirlik):** bölüm yönetimi, yazıcı (CUPS),
  gerçek PTY uçbirim, fiziksel cihazda LAN/Wi-Fi sınaması.
- **P2 (ekosistem):** Waydroid, native mağaza akışları (platform kurallarına
  uygun kaynaklarla), gelişmiş snap/tray/sistem tepsisi.
