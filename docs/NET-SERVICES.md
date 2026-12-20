# BabelOS Ağ Servisleri — smbd (Samba) ve sshd (OpenSSH)

> **Kapsam:** ISO görüntüsünde kurulu olan NetworkManager, Samba ve OpenSSH; ayrıca canlı oturumda Bluetooth servisi. Web demosu bu servislerin kurulum durumunu ve yapılandırmasını
> gösterir — tarayıcı sandbox'ı ham TCP soketine erişemediği için servisler
> yalnızca ISO'da çalışır (dürüst sınır).

## Ağ servisleri

| Servis | Port | Karşılığı | Neden |
|---|---|---|---|
| **NetworkManager** | — | Ağ bağlantı yöneticisi | Ethernet/Wi-Fi aygıtlarını yönetir; gerçek bağlantı uyumluluğu cihazda test edilmelidir |
| **smbd** (Samba) | 445/TCP | Windows dosya paylaşımı | BabelOS'u ağa katan herkesin Windows/Gezgini'nden bağlanması — `\\babelos` |
| **sshd** (OpenSSH) | 22/TCP | Uzak kabuk | Kötü gün kurtarıcısı: fiziksel erişim yoksa terminal erişimi (rescue, yönetim) |

## ISO entegrasyonu (tek doğruluk kaynağı: `src/os/buildkit.ts`)

1. **Paket listesi** (`packages.x86_64`): `networkmanager`, `openssh`, `samba`, `bluez` ve `bluez-utils` — mkarchiso airootfs'e kurar (canlı ISO dahil).
2. **`/etc/samba/smb.conf`** kit dosyası olarak airootfs'e gömülü
   (`babelos-profile/airootfs/etc/samba/smb.conf`):
   - `[homes]` — her kullanıcının ev dizini (yazılabilir, yalnız sahibi)
   - `[public]` — `/srv/samba/public` (yalnızca `babel` kullanıcısı)
   - `security = user`, misafir girişi kapalı (`map to guest = never`)
3. **Etkinleştirme:**
   - **Canlı ISO:** Hyprland exec-once NetworkManager, nftables, smbd, sshd ve Bluetooth servisini başlatır; oturumda PipeWire kullanıcı servisleri de açılır.
   - **Disk kurulumu (`babel-install`):** NetworkManager, sshd, smbd ve nftables açılışta etkinleştirilir. Bluetooth/PipeWire kullanıcı oturumu servisleri ayrıca oturum başlatma ayarlarına bağlıdır.
4. **Açılış sırası:** servisler `network-online.target`'i beklemez; IP
   NetworkManager tarafından sonradan verilir — smbd/sshd arayüz bağlanmadan
   da çalışır, bağlantıları bekler.

## Güvenlik notları (dürüst sınır)

- **sshd:** parola girişi varsayılan olarak açık, ancak **anahtar
  doğrulaması önerilir** (`~/.ssh/authorized_keys`). Canlı ISO'da `babel`
  kullanıcısının parolası ilk girişte belirlenir. nftables INPUT varsayılanı
  drop'tur ve yalnızca gerekli portları açar; yine de sshd parola girişini
  güvenilen ağlar dışında kullanmayın ve anahtar doğrulaması tercih edin.
- **smbd:** yazma paylaşımı yalnızca ev dizini ve `/srv/samba/public`;
  anonim/misafir erişimi kapalı. ISO görüntüsünün kendisi (`/run/archiso`)
  paylaşılmaz.
- **Ağ köprüsü web'de yok:** tarayıcı `connect()` için yalnızca
  `fetch`/WebSocket/EventSource kullanabilir — raw socket yok. Bu yüzden
  servisler web demosunda "çalışıyor" gibi görünmez; kurulum ve yapılandırma
  Denetim Masası → Ağ'da gösterilir.

## Güvenlik duvarı (nftables)

ISO, `/etc/nftables.conf` ile **varsayılan reddet** politikasıyla açılır
(`nftables` servisi `systemctl enable` ile etkin):

- **INPUT**: drop — yalnızca loopback, mevcut bağlantılar, DNS/DHCP
  yanıtları, ICMPv6 ve `22/tcp` (sshd) + `445/tcp` (smbd) kabul edilir
- **FORWARD**: drop (yönlendirme yok)
- **OUTPUT**: accept (giden trafik serbest)

ISO workflow'undaki `install-smoke.py`, QEMU canlı ortamında sshd/Samba portlarını, nftables/NetworkManager/Bluetooth etkinliğini, yüklü nftables INPUT `policy drop` ve TCP 22/445 izinlerini, ayrıca PipeWire/ALSA paketleri ile kullanıcı ünitelerinin varlığını kontrol eder (PORTSMOKE-OK). Bu, fiziksel ağ/aygıt çalışmasını doğrulamaz.

## Kullanım (ISO)

```bash
# Durum
systemctl status smbd sshd

# Windows/Gezgini'den
#   \\babelos\homes   → ev dizini
#   \\babelos\public  → genel paylaşım (/srv/samba/public)

# Uzak kabuk
ssh babel@192.168.1.x
```

## Yol haritası

- [x] Paketler + yapılandırma + etkinleştirme (kit dosyaları)
- [x] Denetim Masası → Ağ servis kartları (web görünür)
- [x] ISO UEFI install smoke'ta sshd/Samba portları, nftables/NetworkManager/Bluetooth etkinliği ve PipeWire/ALSA paket-kullanıcı üniteleri doğrulanır (`PORTSMOKE-OK`); fiziksel aygıt bağlantısı doğrulanmaz
- [x] nftables varsayılan INPUT/FORWARD reddet politikası kurulu ve etkin
- [ ] Gerçek LAN/kurumsal ağ, Wi-Fi ve parola/anahtar politikası fiziksel cihazda sınanmalı
- [ ] Samba yazıcı paylaşısı (CUPS köprüsü) — talebe göre
