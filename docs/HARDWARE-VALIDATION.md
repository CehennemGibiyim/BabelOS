# BabelOS donanım doğrulama matrisi

Durum: 2026-12-13. Bu belge test kapsamını tanımlar; fiziksel cihaz sonuçları henüz yoktur. CI/QEMU başarısı BIOS/UEFI açılışını ve sanal `virtio` aygıtlarıyla kurulum akışını gösterir; gerçek GPU, Wi-Fi, ses, Bluetooth, pil veya firmware desteğini kanıtlamaz.

## Mevcut otomatik kanıt

| Yetenek | CI/QEMU kanıtı | Fiziksel donanım durumu |
|---|---|---|
| ISO üretimi ve paket çözümleme | Arch `mkarchiso` workflow’u | ISO farklı PC üreticilerinde çalıştırılmadı |
| BIOS/UEFI boot | CI serial boot smoke + OVMF UEFI install smoke | Gerçek BIOS/UEFI firmware doğrulanmadı |
| Temel disk kurulumu | İzole QEMU `virtio` diske kurulum ve kurulu diskin EFI boot testi | NVMe/SATA/eMMC, farklı bölümleme ve mevcut OS ile çoklu boot denenmedi |
| Servis/portlar | QEMU install smoke’ta nftables, sshd/Samba portları, NetworkManager/Bluetooth etkinliği ve PipeWire/ALSA paket-kullanıcı ünitesi varlığı | Gerçek router/LAN/kurumsal ağ, Wi-Fi bağlantısı, ses aygıtı üretimi veya Bluetooth aygıt eşleşmesi yok |
| GPU/ekran | CI görüntü donanımı testi yapmıyor | Intel/AMD/NVIDIA, hibrit grafik, çoklu ekran, çözünürlük/uyku sonrası ekran denenmedi |
| Wi-Fi/Ethernet | CI ağ modeli yerel fiziksel aygıtı sınamıyor | NetworkManager başlatma eklendi; firmware, WPA2/3, roaming, captive portal doğrulanmadı |
| Ses | Önceki ISO’da kullanıcı sesi için açık PipeWire yığını yoktu; PipeWire/WirePlumber ve ALSA paketleri eklendi | Çıkış/giriş aygıtı, mikrofon, Bluetooth ses codec’leri gerçek cihazda denenmedi |
| Bluetooth | `bluez`/`bluez-utils` var; oturum başlangıcında servis başlatılıyor | Eşleştirme, yeniden bağlanma, kulaklık/klavye ve ses profilleri denenmedi |
| Dokunmatik/giriş | libinput paket ve Hyprland touchdevice yapılandırması | Touchpad gestures, tablet kalemi, çoklu dokunuş, farklı DPI ölçülmedi |
| Güç/pil | Çalışan raporda ACPI/power-supply ve uyku kiplerini okuma | Uyku/uyanma, pil yüzdesi, kapak davranışı ve güç tüketimi denenmedi |
| Güvenli önyükleme | ISO UEFI OVMF ile boot ediyor; Secure Boot imza testi yok | Secure Boot açıkken boot doğrulanmadı; imzalı boot zinciri iddia edilmiyor |

## Bu turda yapılan P0 hazırlığı

- Canlı ISO oturumunda `NetworkManager`, `nftables`, `sshd`, `smbd` ve Bluetooth servisi başlatılır; kurulu sistemde NetworkManager zaten boot’ta etkinleştirilir.
- Kurulum paket listesine PipeWire, ALSA eklentileri ve WirePlumber eklendi; Hyprland oturumunda kullanıcı PipeWire socket’leri ve WirePlumber başlatılır.
- `babel-hwreport` BIOS/UEFI, kernel cmdline, Wi-Fi/ağ, Bluetooth, ses, pil/ACPI ve ekran durumlarını raporlar. Rapor varsayılan olarak yalnız kullanıcı tarafından okunabilir oluşturulur, SMART seri numaralarını dışarı vermez ve dosya yazma hatasını başarı diye bildirmez. Rapor araçları kurulu olmayan/aygıt bulunmayan durumu ayrı belirtebilir; bu rapor sürücü kurmaz veya donanımı değiştirmez. `tests/hardwareReport.test.ts` sahte aygıt komutlarıyla rapor içeriğini, 0600 izinlerini, seri numarası sızıntısı olmadığını ve yazma hatasını doğrular.

Bu değişiklikler otomatik test ve ISO workflow’unda doğrulanmadan kullanıma hazır sayılmaz. Rapor çıktısı paylaşılmadan önce kullanıcı tarafından gözden geçirilmelidir; PCI/USB aygıt modelleri gibi cihaz envanteri içerir.

## Gerçek cihaz kabul testi — her cihaz için ayrı kayıt

1. **Kimlik ve güvenli hazırlık:** cihaz modeli, CPU mimarisi, UEFI/BIOS modu, Secure Boot durumu ve ISO SHA-256 kaydı. Kişisel diske kurulum yapmadan önce harici yedek; önce live USB testi.
2. **Açılış ve ekran:** cold boot, çözünürlük, parlaklık, harici ekran/portlar, compositor yeniden başlatma. Hataları ve `journalctl -b` ilgili bölümünü kaydet.
3. **Ağ:** kablolu ve Wi-Fi aygıtlarının görülmesi, bir WPA2/3 erişim noktasına bağlanma, DNS/HTTPS erişimi, bağlantı kopup dönmesi. Yerel sshd/Samba yalnız güvenilen LAN’da ve varsayılan firewall ile sınanmalı.
4. **Ses ve Bluetooth:** dahili/harici hoparlör, kulaklık çıkışı, mikrofon girişi; Bluetooth klavye/fare ve kulaklık eşleştirme, oturumdan çıkıp dönme. `wpctl status`, `bluetoothctl show` ve servis durumu kaydedilmeli.
5. **Girdi/güç:** touchpad, tekerlek, gesture, dokunmatik/kalem varsa koordinat ve dönüş; pil/AC, uyku ve uyanma, kapağı kapat/aç, uyanınca Wi-Fi/ses/ekranın geri gelişi.
6. **Depolama/kurulum:** kurulum öncesi `lsblk` ve SMART raporu, yalnız ayrılmış hedef diskte kurulum, yeniden başlatma, dosya sistemi/EFI mount, güncelleme ve kurtarma testi. Sahip olunan önemli diske deneysel kurucu çalıştırılmamalı.
7. **Sonuç:** her satır `PASS / FAIL / NOT TESTED`, cihaz/firmware bilgisi ve gözlemle kayıt altına alınmalı. Tek modelin geçmesi tüm donanımlara destek iddiası değildir.

## Destek iddiası için engeller

- Donanım matrisi yokken “her PC’de çalışır”, “tüm sürücüler hazır” veya Secure Boot desteği iddia etme.
- Waydroid gerçek cihaz/kernel binder doğrulaması olmadan tamamlanmış sayılmaz.
- Wine yürütmesi `docs/WINE-SECURITY-REVIEW.md` NO-GO kararı çözülüp bağımsız inceleme yapılmadan kapalı kalır.
- Bu sandbox’ta `pacman` ve fiziksel PC bulunmadığından burada yapılmayan cihaz testleri CI sonucu olarak sunulamaz.
