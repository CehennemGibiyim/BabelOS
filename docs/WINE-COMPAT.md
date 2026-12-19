# Wine / İkili Uyumluluk Araştırması — Windows uygulamaları BabelOS'ta

> Kaynaklar: [Wine nasıl çalışır (2026)](https://elsolitario.org/en/2026/10/19/wine-what-it-is-and-how-it-runs-windows-apps/) · [Wine mimarisi (DeepWiki)](https://deepwiki.com/wine-mirror/wine/1-wine-architecture-overview) · [Wine/Proton yol gösterici](https://techyorker.com/how-linux-compatibility-layers-run-windows-software/) · [Proton (Wikipedia)](https://en.wikipedia.org/wiki/Proton_(software)) · [Proton 11.0-3](https://www.linuxjournal.com/content/valves-proton-110-3-brings-15-more-games-linux-better-vr-controller-and-graphics-support) · [Çeviri katmanları (FEX/Box64/DXVK)](https://heldgames.com/guides/translation-layers-explained) · [Wine sorunları / anti-cheat](https://linuxvox.com/blog/problems-with-wine-linux/)

## Amaç

"Tüm programları çalıştır" vizyonunun diğer büyük ayağı: **Windows .exe/.msi uygulamaları**. Emülatör veya VM olmadan, Wine uyumluluk katmanıyla — mimari, sınırlar ve BabelOS ISO yol haritası.

## Wine nasıl çalışır? (emülatör değil)

- **CPU native çalışır:** x86/x86-64 makine kodu olduğu gibi koşar; Wine sadece **sistem kütüphanelerini değiştirir** (kernel32, user32, ntdll, gdi32) — her Windows çağrısı Linux eşdeğerine çevrilir: `CreateFileW` → `open()`, `VirtualAlloc` → `mmap()`, pencere çizimi → Wayland/X11.
- **PE loader:** .exe (Portable Executable) formatını okur, bölümleri eşler, import edilen DLL'leri bağlar — gerçek Windows yükleyicisi gibi.
- **PE/Unix split:** PE tarafı Windows çağırış düzeni (stdcall) + veri yapıları; Unix tarafı host syscall'lara köprü; `__wine_syscall_dispatcher` iki adres alanını birleştirir. Unix sinyalleri Windows istisnalarına çevrilir (SEH çalışır).
- **wineserver:** prefix içindeki tüm süreçlerin paylaştığı daemon — handle'lar, mutex/event, pencere mesaj kuyrukları.
- **WINEPREFIX:** izole ortam (`~/.wine`): sahte `drive_c`, registry (system.reg/user.reg). Karmaşık her program için ayrı prefix.
- **Grafik yolu:** WineD3D (D3D→OpenGL, eski/varsayılan) yerine **DXVK** (Direct3D 8/9/10/11 → Vulkan) ve **VKD3D-Proton** (Direct3D 12 → Vulkan) — Vulkan çoğu modern donanımda native Direct3D'den **daha hızlı** olabilir.
- **Proton** (Valve): Wine fork'u + DXVK + VKD3D-Proton + esync/fsync + shader önbellek → Steam Deck'te varsayılan; Steam'in en çok oynanan oyunlarının büyük kısmı ProtonDB'de çalışır (Proton 11, Kasım 2026).
- **32-bit:** yeni WoW64 (Wine 9.0+) 32-bit .exe'yi 64-bit süreçte çalıştırır; eski multiarch yolu (wine32) hâlâ yaygın.
- **ARM donanım:** FEX-Emu / Box64 dinamik x86→ARM çevirisi + Proton'un ARM64 desteği (Proton 11.0).

## Sınırlar (dürüst)

1. **Kernel anti-cheat (Ring 0):** Vanguard, nProtect, EA AC — Windows çekirdek sürücüsü gerektirir; Wine tamamen user-space'te çalışır → **imkansız**. EAC/BattlEye opsiyoneldir; yayınçı Linux köprüsünü açmazsa çalışmaz (areweanticheatyet.com).
2. **DRM/kopya koruma:** Windows servislerini/timing'i denetleyen sistemler tutarlılık bulamayabilir.
3. **Windows kernel sürücüleri** (donanım aygıtları) — user-space'te taşınamaz; VM/passthrough gerekir.
4. **Wine sandbox değildir:** kötü niyetli .exe Linux kullanıcısının dosyalarına erişebilir → BabelOS'ta konteyner/izin katmanı ile sarmalanmalı.
5. Uyumluluk **uygulamaya özgüdür:** WineHQ AppDB (Platinum/Gold/Silver/Bronze) ve ProtonDB referans alınır.

## BabelOS'a uyarlama

### Web demosu (şu an)
Tarayıcıda .exe çalıştırmak **mümkün değil** (sandbox). Web demosunda dürüst durum: kapalı; karşılığı olan programlar web'de çalışır (Mağaza → "Çalıştır").

### ISO hedefi (yol haritası)
BabelOS ISO Linux dağıtımı → Wine/Proton doğrudan uyar:

1. **Çekirdek/sürücü:** x86_64 + 32-bit (i386 multiarch veya WoW64), **Vulkan** (Mesa/radv) — DXVK için şart.
2. **Paketler:** `wine` + `winetricks` + DXVK + VKD3D-Proton; Visual C++/.NET runtime'ları winetricks ile.
3. **Mağaza köprüsü:** BabelStore'da "Windows" kategorisi → `.exe`/`.msi` kurulumu → her program için **ayrı prefix** → `wine <exe>` → pencere BabelOS masaüstünde.
4. **Uyumluluk veri:** kurulum öncesi AppDB/ProtonDB derecesi gösterilir (Platinum/Gold önerilir); bilinen başarısızlar dürüstçe işaretlenir.
5. **Güvenlik:** Wine süreci BabelOS konteyner/izin politikasıyla çalışır (fs sandbox + ağ politikası) — Wine'ın sandbox olmaması telafi edilir.
6. **Oyun:** Proton + DXVK; shader önbelleği ilk çalıştırmada derlenir (takılma normal).

### Karşılaştırma: hangi katman ne yapar

| Katman | Görev | BabelOS ISO'da |
|---|---|---|
| **Wine** | Win32 API → POSIX | ✓ temel paket |
| **DXVK / VKD3D-Proton** | Direct3D → Vulkan | ✓ oyun/görsel |
| **Proton** | Wine + DXVK + yamalar | ✓ oyun modu |
| **FEX/Box64** | x86 → ARM çevirisi | yalnız ARM donanımda |
| **VM (KVM)** | tam Windows çekirdeği | anti-cheat/DRM son çare |

## Modüler Wine MVP (ilk uygulama)

Wine/Winetricks ISO'ya önceden gömülmez; kullanıcı isteğiyle kurulan modüldür. ISO kitine `babel-runtime-wine` komutu eklenmiştir:

- `babel-runtime-wine status` — paketlerin kurulu olup olmadığını bildirir.
- `sudo babel-runtime-wine install` — x86_64 ve pacman kontrolü yapar, kullanıcıdan açık onay alır; `pacman -Syu --needed wine wine-mono winetricks` ile güncel sistemi tek işlemde günceller ve paketleri kurar. Böylece Arch'ın tehlikeli kısmi yükseltmesi (`-Sy`) yapılmaz.
- Wine ISO paket listesinde yer almaz; temel ISO boyutu artmaz.
- **Bu yalnızca runtime paket kurulumudur; EXE başlatma, ayrı prefix arayüzü veya sandbox değildir.** Kurulum betiği güvenilmeyen Windows uygulaması çalıştırmaz ve açıkça sandbox/başlatıcının henüz olmadığını söyler. Uygulama çalıştırma ancak ayrı prefix + bubblewrap/systemd izolasyonu tasarlanıp test edildikten sonra açılmalıdır.
- Web demosunda host komutlarını çalıştırma yetkisi yoktur; dolayısıyla bu komut yalnız kit üzerinden üretilen Linux ISO'da kullanılabilir.
- `GET /api/runtime/wine` BabelD API'si sabit üç paket için `pacman -Q` yapar ve salt-okunur JSON döndürür. Denetim Masası Uyumluluk kartı ISO'da bu durumu ve eksik paket/komut bilgisini gösterir; web demosunda host API erişilemez mesajı gösterilir. Durum uç noktası paket kurmaz, komut/parametre almaz.
- Uyumluluk panelindeki **Wine modülünü kur** eylemi kullanıcıya kapsamı (sistem güncellemesi + Wine paketleri) açıklar; ardından `pkexec` sistem kimlik doğrulama penceresi ister. API hiçbir istemci komutunu kabul etmez: 15 saniye hız sınırı/tek etkin iş, `Origin: null` şartı, boş JSON gövdesi, sabit root-owned `/usr/local/libexec/babelos-wine-install` betiği ve yalnız sabit `pacman -Syu --needed --noconfirm wine wine-mono winetricks` çağrısı vardır. D-Bus üzerinden Polkit GNOME ajanı ISO oturumunda başlatılır.
- API `GET /api/runtime/wine/tasks/<id>` ile yalnız bellekte tutulan sınırlı görev çıktısı/durumunu verir; 40 satır × 500 karakterle sınırlandırılır. Uygulama kurulumu/çalıştırması bu uçlardan yapılamaz.
- Güvenlik sınırı: Polkit kimlik doğrulaması yerel kullanıcıyı yetkilendirir; bu, Wine ile çalıştırılan Windows uygulamasını sandbox etmez. `.exe` yürütme hâlâ kapalıdır. İstemciden komut argümanı, paket listesi veya URL alınmaz.

### Aşamalı teslimat

1. **MVP-1:** isteğe bağlı paket kurulum komutu + durum kontrolü, ISO'da varsayılan kapalı.
2. **MVP-2:** Denetim Masası'ndan Polkit ile yönetici onaylı modül kurulumu ve görev ilerlemesi; Babeld root olmaz, yalnızca sabit paket kurucu çağrılır.
3. **MVP-3a:** `babel-wine create/list/remove` ile uygulama başına prefix ve geliştirici için `babel-wine smoke <id>`. `install` ve `run` CLI komutları mevcut olsa da açık bir fail-closed kapısıyla güvenlik incelemesi bitene kadar devre dışıdır. Bubblewrap taslağı `--unshare-all` (ağ yok), `/usr` ve `/etc` salt okunur, host home ve D-Bus bağlı değil; prefix yazılabilir, Wayland soketi ile varsa DRM render node'ları paylaşılır. Bu tasarım henüz güvenlik onayı değildir.
   - Kurulum için ilk dilim tek `.exe` dosyasıdır; çevresindeki dosyaları olan çok parçalı yükleyiciler henüz desteklenmez.
   - Testler `install` ve `run` komutlarının fail-closed reddedildiğini ve Bubblewrap'ın hiç çağrılmadığını doğrular. `babel-wine verify`, workflow `50206293816` içinde gerçek Bubblewrap ile geçti: host-home sentinel okunamadı ve sandbox host loopback listener'a bağlanamadı. Aynı çalışmada Wine/Weston process smoke, ISO build, boot smoke ve install smoke da geçti. Bu testler kötü amaçlı yazılıma karşı kesin güvence veya tam güvenlik incelemesi değildir. Aşağıdaki MVP-3c incelemesi Wayland paylaşımını ve kaynak sınırlarını değerlendirmiş, mevcut yapılandırma için **NO-GO** kararı vermiştir.
4. **MVP-3b (runtime smoke doğrulandı):** manuel `ISO build + boot smoke` workflow'unda gerçek Wine + Bubblewrap + Weston headless Wayland altında `wine notepad` süreci ve temizliği CI'da test edilir. Run `50146072388` ve güncel run `50206293816` başarılı oldu. Güncel çalışmada ayrıca host-home sentinel ve host-loopback negatif testleri ile ISO build/boot/install smoke'ları geçti. Bunlar güvenlik sertifikasyonu değildir.
5. **MVP-3c (güvenlik incelemesi — NO-GO):** `docs/WINE-SECURITY-REVIEW.md` Wayland compositor istemci soketi ve DRM render node'larının saldırı yüzeyini, ayrıca mevcut cgroup CPU/bellek/PID sınırlarının yokluğunu kaydeder. Home/loopback CI negatif testleri geçmiş olsa da bu eksikler nedeniyle kapı **açılmadı**; EXE kurulumu/çalıştırması fail-closed kalır. Yeniden değerlendirme öncesi kaynak limitleri, sınırlı pencere/Wayland entegrasyonu ve bağımsız inceleme gerekir.
6. **MVP-4:** Mağaza Windows kategorisi, uyumluluk verisi ve isteğe bağlı DXVK/VKD3D oyun bileşenleri.
7. Sonra Android için aynı modüler sınırda Waydroid araştırması/uygulaması.

## Sıraya alınanlar

- [ ] ISO çekirdeğine 32-bit + Vulkan bayrakları
- [ ] ISO'ya wine/winetricks/DXVK paket gömme
- [ ] BabelStore → .exe → ayrı prefix kurulum köprüsü + AppDB derecesi gösterimi
- [ ] Wine süreci için konteyner/izin politikası (sandbox olmayan Wine'ı sarmak)
