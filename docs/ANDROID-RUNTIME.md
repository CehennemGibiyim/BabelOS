# Android Runtime Araştırması — Waydroid yolu

> Kaynaklar: [Waydroid DeepWiki (mimari)](https://deepwiki.com/waydroid/waydroid) · [waydro.id](https://waydro.id/) · [Waydroid 2026 rehberi](https://ubuntuportal.com/guides/run-android-apps-ubuntu-2026-waydroid/) · [Waydroid vs Redroid vs Anbox](https://www.pistack.xyz/posts/2026-06-07-self-hosted-android-emulation-containerization-waydroid-redroid-anbox-guide/) · [ArchWiki Waydroid](https://wiki.archlinux.org/title/Waydroid) · [7 Android emülatörü (2026)](https://thedroidguy.com/best-android-emulator-linux-1087692) · [Android Emulator vs Waydroid vs Anbox](https://androidmobiles.org/android-emulator-vs-waydroid-vs-anbox-comprehensive-cpu-gpu-performance-showdown/)

## Amaç

"Tüm işletim sistemlerini kapsayan" vizyonunun **en büyük boşluğu**: native Android uygulamaları (oyun, bankacılık, kamera vb.). Web/PWA karşılığı olmayan uygulamalar için bir **Android çalışma zamanı** gerekir. Bu araştırma, Linux masaüstünde çalışan seçenekleri ve BabelOS'a (özellikle ISO hedefine) uyarlamayı değerlendirir.

## Seçenekler karşılaştırması

| | **Waydroid** | Redroid | Anbox | Android Emulator (AVD) | Genymotion |
|---|---|---|---|---|---|
| Mimari | **LXC konteyner, host kernel** | Docker konteyner | LXC (arşivlendi ❌) | QEMU/KVM tam VM | VirtualBox VM |
| Android | 13 (LineageOS; 1.6.3 ile Android 16 image) | 8.1–14 (AOSP) | 7.1–10 (ölü) | 15/16 (Pixel) | 5–16 |
| CPU | **native** (~%95) | native | native | KVM, iyi | iyi |
| GPU | **doğrudan host GPU (DRI)** — Intel/AMD sorunsuz, NVIDIA yazılım render | %85–90 (Virgl) | NVIDIA'da %70 | Vulkan/ANGLE, ağır | orta |
| Wayland | **zorunlu** | headless (scrcpy) | — | — | önerilir |
| ARM çevirisi | libhoudini (Intel) / libndk (AMD) | libndk | libhoudini | evet | sınırlı |
| Google Play | GAPPS image ile (Play Protect sorunu olabilir) | manuel | — | tam | opsiyonel |
| RAM/disk | **<1 GB boşta, ~3.5 GB disk** | hafif | — | 4–8 GB VM başına | ağır |
| Durum (2026) | **aktif** (1.6.3, Mayıs 2026) | aktif | **arşivlendi (Şub 2024)** | aktif | ticari |

**Kazanan: Waydroid.** Tek Linux-native, aktif geliştirilen, masaüstü entegrasyonlu (multi-window → Android uygulamaları masaüstü penceresi olarak) çözüm. Anbox ölü; AVD geliştirme amaçlı ağır; Redroid headless/CI.

## Waydroid — çalışma prensibi

- Android, **LXC konteynerinde** host kernel'i paylaşır (namespace'ler: user/pid/uts/net/mount/ipc) → ikinci kernel yok, near-native performans, saniyelerde açılış.
- Görüntü: **Wayland** compositor'a doğrudan render (X11'de çalışmaz — nested compositor: cage/weston).
- **binder** kernel modülü şart (Android IPC). Modern distro çekirdekleri içerir; ISO çekirdeğimize `CONFIG_ANDROID_BINDER_IPC` / `BINDERFS` eklenmeli.
- GPU: `/dev/dri/renderD*` doğrudan — Intel/AMD Mesa ile sorunsuz; NVIDIA'da yazılım render gerekir.
- Görsel: LineageOS system+vendor image (~3 GB, OTA'dan); GAPPS opsiyonel.
- ARM-only APK'ler için libhoudini/libndk (waydroid-script) — Java/Kotlin uygulamaları çoğunlukla sorunsuz; ağır ARM-native oyunlar değişken.
- Sınırlar: kamera passthrough yok, Bluetooth doğrudan yok, Widevine L3 (480p/720p), Play Integrity kontrolü bazı uygulamaları engelleyebilir.

## BabelOS'a uyarlama

### Web demosu (şu an)
Tarayıcı içinde LXC/binder/Wayland **mümkün değil** (sandbox sınırı). Web demosunda dürüst durum: Android runtime kapalı; Play uygulamalarının **web karşılıkları** çalışır (Mağaza → Google Play → Çalıştır, PR #73).

### ISO hedefi (yol haritası)
BabelOS ISO zaten bir Linux dağıtımı olacak → Waydroid doğrudan uyar. Henüz Waydroid/APK yükleme ve çalıştırma entegrasyonu yoktur.

İlk, yalnızca tanılama amaçlı adım olarak ISO kitine `babel-runtime-android status` eklendi. Bu **salt okunur** komut mimariyi, aktif Wayland soketini, binder aygıt/modül/çekirdek ayarlarını ve Waydroid komutunu raporlar; paket kurmaz, modül yüklemez ve Android imajı başlatmaz. Eksik önkoşul varsa başarısız çıkar. Bu tespit Waydroid uyumluluğunu veya güvenliği sertifikalandırmaz.

Paket kaynağı denetimi (`android-package-audit` CI) Waydroid `1.6.3-1` ve LXC'nin Arch `extra` imzalı deposunda bulunduğunu ve imza doğrulama metadatasını gösterdi (PR #111 CI). ISO'ya varsayılan eklenmez. Uyumlu x86_64 BabelOS kurulumunda kullanıcı isteğe bağlı olarak `sudo babel-runtime-android install` çalıştırabilir: komut Kali deposu ve pacman imza politikasını kontrol eder, tam `pacman -Syu --needed waydroid lxc` işlemi öncesi onay ister; Snapper root yapılandırılmışsa pre/post snapshot alır ve `babelos-update rollback` ile geri dönüş yolunu gösterir. Snapper yoksa açıkça tam sistem geri alma olmadığı uyarısını verir. Bu **yalnızca runtime paketlerini kurar**; Waydroid imajlarını indirme/başlatma, binder modülü yükleme veya Google Play kurma yapmaz. `status` ile önkoşulları tekrar denetleyin. Bu CI depo sorgusu, gerçek cihaz kurulumu değildir.

1. **Çekirdek:** `CONFIG_ANDROID_BINDER_IPC=y`, `CONFIG_ANDROID_BINDERFS=y`, `CONFIG_PSI=y`, loop/netlink modülleri; `binder_linux` modül yükleme.
2. **Paket:** `waydroid` + LXC + gbinder paketleri ISO'ya gömülür; `waydroid-container.service` etkin.
3. **Görüntü:** ISO masaüstü Wayland compositor üzerinde çalışır (kiosk Chromium + Wayland yeterli); X11 yok.
4. **Image:** ilk kurulumda OTA'dan system+vendor image (~3 GB); GAPPS opsiyonu kurulum sihirbazında.
5. **Mağaza entegrasyonu:** BabelStore'da "Android" kategorisi → `.apk` kurulumu → `waydroid app install` → uygulama masaüstünde pencere olarak açılır (multi-window).
6. **Masaüstü köprüsü:** bildirim/pano paylaşımı (`persist.waydroid.clipboard_sharing`), dosya paylaşımı (`/var/lib/waydroid/data/media/0/` ↔ BabelOS Dosyalar).

### Güvenlik
AppArmor profilleri + konteyner izolasyonu (Waydroid kurulumunda uygulanır); Android konteyneri ağ köprüsü `waydroid0` ile yalıtılmış — BabelOS ağ politikasına bağlanır.

## Sıraya alınanlar

- [x] ISO kitine salt okunur `babel-runtime-android status` önkoşul raporu; kit/shell testleri geçti ve bu sandbox'ta beklenen `Not ready` çıktısı doğrulandı. Arch BabelOS donanımında henüz çalıştırılmadı.
- [x] İsteğe bağlı `babel-runtime-android install`: yalnızca imzalı Arch depolarından Waydroid/LXC kurar, tam `pacman -Syu` uygular, Kali/imza kapısı ve kullanıcı onayı vardır; image init/Play kurmaz. CI kaynak denetimi PR #111'de geçti; gerçek Arch donanım kurulumu bekliyor.
- [ ] ISO çekirdek yapılandırmasına binder/PSI bayrakları
- [ ] ISO'ya waydroid paket gömme + ilk kurulum image akışı
- [ ] BabelStore → .apk → `waydroid app install` köprüsü
- [ ] Pano/bildirim/dosya paylaşımı köprüsü (BabelOS ↔ Android)
