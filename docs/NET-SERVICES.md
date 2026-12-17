# BabelOS Ağ Servisleri — smbd (Samba) ve sshd (OpenSSH)

> **Kapsam:** ISO görüntüsünde kurulu ve otomatik etkin olan iki temel ağ
> servisi. Web demosu bu servislerin kurulum durumunu ve yapılandırmasını
> gösterir — tarayıcı sandbox'ı ham TCP soketine erişemediği için servisler
> yalnızca ISO'da çalışır (dürüst sınır).

## neden bu ikisi?

| Servis | Port | Karşılığı | Neden |
|---|---|---|---|
| **smbd** (Samba) | 445/TCP | Windows dosya paylaşımı | BabelOS'u ağa katan herkesin Windows/Gezgini'nden bağlanması — `\\babelos` |
| **sshd** (OpenSSH) | 22/TCP | Uzak kabuk | Kötü gün kurtarıcısı: fiziksel erişim yoksa terminal erişimi (rescue, yönetim) |

## ISO entegrasyonu (tek doğruluk kaynağı: `src/os/buildkit.ts`)

1. **Paket listesi** (`packages.x86_64`): `openssh` (zaten vardı) + `samba`
   eklendi — mkarchiso airootfs'e kurar (canlı ISO dahil).
2. **`/etc/samba/smb.conf`** kit dosyası olarak airootfs'e gömülü
   (`babelos-profile/airootfs/etc/samba/smb.conf`):
   - `[homes]` — her kullanıcının ev dizini (yazılabilir, yalnız sahibi)
   - `[public]` — `/srv/samba/public` (yalnızca `babel` kullanıcısı)
   - `security = user`, misafir girişi kapalı (`map to guest = never`)
3. **Etkinleştirme:**
   - **Canlı ISO:** Hyprland `exec-once = sudo systemctl start smbd sshd`
     (oturum açılınca servisler başlar)
   - **Disk kurulumu (`babel-install`):** `systemctl enable … sshd smbd`
     — açılışta otomatik başlar
4. **Açılış sırası:** servisler `network-online.target`'i beklemez; IP
   NetworkManager tarafından sonradan verilir — smbd/sshd arayüz bağlanmadan
   da çalışır, bağlantıları bekler.

## Güvenlik notları (dürüst sınır)

- **sshd:** parola girişi varsayılan olarak açık, ancak **anahtar
  doğrulaması önerilir** (`~/.ssh/authorized_keys`). Canlı ISO'da `babel`
  kullanıcısının parolası ilk girişte belirlenir. Güvenlik duvarı yok —
  yalnızca kendi ağınızda kullanın.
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

Her ISO derlemesinde `install-smoke.py` canlı sanal makinede
`ss -lnt | grep ':22 '` + `':445 '` + `systemctl is-active nftables`
ile **port doğrulaması** yapar (Aşama 1b — PORTSMOKE-OK).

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
- [ ] ISO QEMU smoke'ta port doğrulaması (boot-smoke sonrası `ss -lnt`)
- [ ] Güvenlik duvarı (nftables varsayılan politikası) — ayrı iş
- [ ] Samba yazıcı paylaşısı (CUPS köprüsü) — talebe göre
