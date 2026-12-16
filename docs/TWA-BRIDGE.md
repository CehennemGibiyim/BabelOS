# Android TWA Köprüsü — Araştırması

> Kaynaklar: [TWA Quick Start (developer.android.com)](https://developer.android.com/develop/ui/views/layout/webapps/guide-trusted-web-activities-version2) · [TWA / OpenPWA](https://openpwa.net/reference/installation/twa/) · [PWABuilder ile Play'e yayınlama](https://progressivewebapps.com/installation/app-stores/) · [PWA → Play (Google codelab)](https://developers.google.com/codelabs/pwa-in-play) · [assetlinks doğrulama tuzakları](https://dev.to/elsaeed_hmd/turning-a-pwa-into-a-signed-android-apk-and-the-file-that-decides-whether-it-opens-as-an-app-31o3) · [Play 2026 rehberi](https://ontest.app/blog/publish-pwa-to-google-play-2026)

## TWA nedir?

**Trusted Web Activity**, bir Android uygulamasının web origin'ini **tarayıcı arayüzü olmadan (tam ekran)** açabilmesidir. APK içerik barındırmaz — sadece bir launcher'dır; sayfayı kullanıcının Chrome'u (veya TWA destekli tarayıcı) kendi motoruyla, kendi çerezleri/service worker'ıyla render eder. Play'deki pek çok "uygulama" aslında web içerikli bir TWA'dır.

### Doğrulama (Digital Asset Links)

Tam ekran gizleme, app ile site aynı sahibe ait diye kanıtlanınca serbest bırakılır:

1. **App → site:** AndroidManifest'de `asset_statements` (bubblewrap otomatik yazar)
2. **Site → app:** origin'de tam olarak `/.well-known/assetlinks.json` (HTTPS, `application/json`, redirect'siz):

```json
[{
  "relation": ["delegate_permission/common.handle_all_urls"],
  "target": {
    "namespace": "android_app",
    "package_name": "com.ornek.uygulama",
    "sha256_cert_fingerprints": ["AA:BB:...:FF"]
  }
}]
```

- **Hangi fingerprint?** Play App Signing ile Google .aab'yi kendi anahtarıyla yeniden imzalar → Play Console → Release → Setup → **App integrity**'den **app signing key** SHA-256'sı alınır (upload key değil!). Yüklü amaç: hem Play anahtarı hem yerel test anahtarı listede olsun.
- Başarısızlık çökmez: tarayıcı Custom Tab'a (URL bar'lı) düşer — en sık neden yanlış fingerprint veya redirect'li dosya.

### Paketleme araçları

| Araç | Tür | Komut/Adım |
|---|---|---|
| **bubblewrap** | Node CLI (Google) | `bubblewrap init --manifest=https://site/manifest.json` → `bubblewrap build` → `.aab` + `.apk`; `bubblewrap fingerprint add <sha256>` → `assetlinks.json` üretir |
| **PWABuilder** | Web GUI (Microsoft) | URL gir → rapor → Package for stores → Android → ZIP (`.aab`, test APK, `assetlinks.json`, keystore) |

Gereksinimler: HTTPS, eksiksiz web manifest (≥512px ikon), service worker (offline sayfa). Google'ın eski "Lighthouse ≥80" zorunluluğu **2023'te kaldırıldı** (Chromium 115) — artık resmi bir eşik yok. Yeni kişisel Play hesabı ise **12 testçi × 14 gün closed test** istiyor (2023-11-13 sonrası hesaplar).

## BabelOS köprüsü — iki yön

### Yön A — Play → BabelOS ("tüm programlar bizde çalışsın")

TWA'lar web içeriklidir ⇒ **web karşılığı vardır** ⇒ BabelOS'ta çalıştırılabilir:

- Mağaza → Google Play kaynağındaki katalog aynasında web karşılığı olan uygulamalar zaten **Çalıştır** ile Babel Web'de açılıyor (PR #73).
- **TWA adayı rozeti:** web karşılığı olan Play uygulamaları aynı zamanda birer TWA adayıdır — kullanıcıya "bu uygulama web tabanlı, BabelOS'ta çalışır" sinyali.
- Sınır: web karşılığı olmayan native Android uygulamaları (oyunlar, kamera vb.) için gerekli olan **Android runtime/AVF** web demosunda yok → ISO hedefi için araştırılacak (Waydroid benzeri katman).

### Yön B — BabelOS → Play ("özgür OS'yi her yere taşı")

BabelOS'un kendi PWA'sını TWA olarak paketleyip Play'e sürmek:

1. `manifest.json` + service worker + ≥512px ikon (web demosunda mevcut altyapı)
2. `bubblewrap init --manifest=<BabelOS URL>` veya PWABuilder → `.aab`
3. Play Console'da uygulama oluştur → internal/closed test track'e yükle
4. Play **app signing** fingerprint'ini `/.well-known/assetlinks.json`'a yaz (Mağaza'daki **TWA Paketleyici** bu dosyayı üretir)
5. Package ID kalıcıdır; web güncellemeleri kodu değiştirmeden yayınlanır

## BabelOS'ta ne yaptık (PR #74)

- **TWA Paketleyici** (Mağaza → Google Play kaynağı): package name + SHA-256 fingerprint gir → geçerli `assetlinks.json` önizlenir ve indirilir; bubblewrap/PWABuilder komutları ekranda. Doğrulama: package formatı (`com.x.y`), fingerprint (20 çift hex, iki noktalı).
- **TWA adayı rozeti:** web karşılığı olan katalog uygulamalarında.

## Sıraya alınanlar

- [ ] ISO hedefi için Android runtime araştırması (Waydroid / AVF) — native Play uygulamaları
- [ ] BabelOS manifest + service worker'ı PWABuilder raporundan geçirme (Yön B, paketleme öncesi)
- [ ] Mağaza katalog aynasına TWA rozetinin veri kaynağı: `web` alanı olan her kayıt otomatik TWA adayı
