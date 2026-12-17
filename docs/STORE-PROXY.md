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

## Test

- `e2e/storeProxy.spec.ts`: whitelist/http/URL reddi, github.com canlı
  başlık (bu ortamda erişilebilir), Mağaza arayüzünde durum rozeti.
