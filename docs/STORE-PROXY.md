# BabelOS Mağaza Katalog Proxy'si

> **Kapsam:** OS-COMPARISON "Bizde olmayanlar" maddesinin kök çözümü —
> çerçeve engelli (`X-Frame-Options` / `frame-ancestors`) mağaza sayfalarına
> sunucu üzerinden erişim. Tek uç noktası, üç ortak: **vite dev**, **vite
> preview** (web demosu) ve **babeld** (ISO).

## Uç nokta

```
GET /babelapi/store-proxy?url=https://...
```

Yanıt (her zaman HTTP 200 + JSON — hatalar da JSON'dur):

```json
{ "ok": true, "status": 200, "title": "BabelOS · GitHub", "url": "https://github.com/..." }
{ "ok": false, "error": "whitelist dışı host: evil.example.com" }
{ "ok": false, "error": "yalnızca https" }
{ "ok": false, "error": "erişim hatası ..." }
```

### Güvenlik kuralları (üç ortakta aynı)

1. **Yalnızca HTTPS** (`http://` reddedilir — sızıntı önleme).
2. **Whitelist**: `apps.microsoft.com`, `play.google.com`,
   `chromewebstore.google.com`, `github.com`, `www.microsoft.com`
   (alt alan adları `host.endsWith("." + h)` ile dahil). Whitelist dışı her
   host dürüst `{ok:false}` alır — **SSRF kapısı açılmaz**.
3. **Yanıt sınırı**: ilk 200 KB okunur, yalnız `<title>` (ilk 200 karakter)
   döner — HTML'in tamamı istemciye taşınmaz (çerçeve politikası by-pass'ı
   değil, yalnız katalog başlığı).
4. **Zaman aşımı**: 8 sn (`AbortSignal.timeout` / `urllib timeout`).

## Ortaklar

| Ortam | Uygulama | Not |
|---|---|---|
| `npm run dev` | `vite.config.ts` → `storeProxyPlugin` (`configureServer`) | Node `fetch` |
| `npm run preview` | aynı plugin (`configurePreviewServer`) | web demosu / e2e |
| ISO (canlı + disk) | `babeld.py` → `/api/store-proxy` (`do_GET`) | Python `urllib` |
| GitHub Pages | **yok** — statik hosting sunucu barındıramaz | Mağaza ayna moduna düşer (dürüst) |

## Arayüz

Mağaza → kaynak paneli → **"Katalog proxy'si (canlı veri)"**:
"Canlı başlığı çek" butonu yanıtı gösterir — `canlı` rozeti (başlık çekilir)
veya `ayna modu` rozeti (hata metniyle). Ayna her zaman yededir; proxy
yokken kullanıcı hiçbir şey kaybetmez.

## Dağıtım (üretim)

- **VPS/Docker**: bu dosyadaki kurallarla hafif bir reverse proxy
  (`node proxy/server.js` veya `babeld.py --http 0.0.0.0:1777` önünde TLS).
- **CDN workers**: aynı whitelist mantığı bir Workers script'e taşınabilir.
- Sınır: yalnızca `title` çıkardığı için içerik sunucuya geri dönmez —
  gizlilik yükü minimal.

## CRX indirme zinciri (`/babelapi/crx-fetch`)

Aynı ailenin ikinci ucu — **Chrome Web Store → indir → `.bext` → kur**:

```
GET /babelapi/crx-fetch?id=<32 karakter a–p>
```

- **URL istemciden gelmez**: `clients2.google.com/service/update2/crx`
  şablonundan sabit kurulur → SSRF kapısı yok; kimlik `[a-p]{32}` ile sınırlı.
- **Yanıt**: `application/octet-stream` ham CRX baytları (16 MB tavanı;
  aşarsa `413`, geçersiz kimlik `400`, upstream hatası `502` — hepsi JSON).
- **Üç ortak**: vite dev/preview middleware (`vite.config.ts`) ve babeld
  (`/api/crx-fetch` + `/babelapi/crx-fetch` takma yolu). GitHub Pages'te yok →
  istemci dürüst "uç noktası yok" hatası alır.
- **İstemci** (`src/os/crx.ts`): CrX2/CrX3 başlığını atlar → ZIP →
  `manifest.json` → `.bext` dönüşümü. Kapsam: CSS içerikleri kural (rules)
  moduna; yalnız JS varsa betik (script) modu (web demosunda kurulmaz —
  extensions.ts dürüst sınırı). Arka plan/popup/DNR/izin listesi atlanır ve
  log'a yazılır. Dönüşüm çıktısı `validateExtension`'dan geçtikten sonra
  imzalı kurulum zincirine (`installFromExtensionText`) girer.
- ISO'da web kabuğu `file://` ile açıldığı için istemci `apiBase()` ile
  `http://127.0.0.1:1777/api/…` mutlak adresini kullanır (babeld tüm
  yanıtlara `Access-Control-Allow-Origin: *` yazar) — store-proxy bunu da
  kapsar.

## Test

- `e2e/storeProxy.spec.ts`: whitelist/http/URL reddi, github.com canlı
  başlık (bu ortamda erişilebilir), Mağaza arayüzünde durum rozeti.
- `e2e/storeCrx.spec.ts`: CRX → `.bext` → kur zinciri (route ile sahte CRX,
  Google'a canlı istek yok) + uç yoksa dürüst hata bildirimi.
- `tests/crx.test.ts`: CrX2/CrX3 başlık çözümü, kalıp → filtre eşlemesi,
  kural/betik modu dönüşümü, `<all_urls>` dürüst reddi, boyut/kimlik kapıları.
