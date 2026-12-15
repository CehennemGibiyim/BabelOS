# BabelOS · Dil Sistemi (babel-core)

BabelOS'un temel vaadi: **dünyadaki her dilde çalışmak.**

## Nasıl çalışır

Web demosu doğrudan canlı masaüstünde başlar. Dil menüsü üst çubuktadır. Aşağıdaki tam açılış dizisi için adresi `#boot` ile aç veya güç menüsünden yeniden başlat.

```
Açılış → BIOS → Dil seçimi (78 dil)
                 │
                 ├─ Yerleşik paket var mı?
                 │     ├─ Tam paket (tr, en) → tümü çevrimdışı, ağ gerekmez
                 │     └─ Çekirdek paket → çevrimdışı çekirdek görünür; eksik
                 │        anahtarlar ilk seçimde babel-core ile tamamlanır
                 │        (önbelleğe alınır, sonraki seçimde kalanlar da tamamlanır)
                 │
                 └─ Paket yok → babel-core devreye girer:
                            1. Arayüz sözlüğünü (STRINGS) AI'a gönderir
                            2. Hedef dile çevirtir
                            3. localStorage'a kaydeder → bir daha sormaz
                            4. Ağ yoksa İngilizce pakete düşer (sistem ölmez)
```

- **Yerleşik (curated) paketler** — 27 dil, elle çevrilmiş, çevrimdışı çalışır:
  `tr, en, de, fr, es, ru, ar, zh, ja, pt, it, nl, pl, cs, sv, uk, hu, ro, bg, el, fi, id, vi, th, ko, he, fa`
  - `tr` ve `en` **tam pakettir** (tüm anahtarlar, tamamen çevrimdışı).
  - Diğer paketler **çekirdek pakettir**: açılış, oturum, üst çubuk, bağlam menüsü,
    bildirim, güç menüsü gibi ~50-120 anahtar. Eksik kalan anahtarlar ilk seçimde
    yapay zeka ile tamamlanır (`needsTopUp` → `learnLocale`), `localStorage'a`
    kaydedilir. Ağ yoksa çekirdek + İngilizce gösterilir; sistem hiçbir dilde ölmez.
- **AI ile öğrenilenler** — paketsiz diller (~50 dil) ilk seçimde öğrenilir ve önbelleklenir
- **RTL desteği** — `ar, fa, he, ur` ve benzerleri için yön otomatik döner
- Sözlük kaynağı: `src/os/i18nDict.ts` → `STRINGS` (Türkçe taban); motor (`tt`, `useT`,
  `learnLocale`, `needsTopUp`) `src/os/i18n.ts` içinde.
- Canlı masaüstü, menüler ve simgeler: `src/os/desktopStrings.ts` (11 sütun). Sütunu
  olmayan dilde bu tablo İngilizce görünür; katkıyla sütun eklenebilir. Tablo değeri
  paket/çekirdek değerini **ezmez** — paket değeri önce gelir.

## Kendi dilini yerleşik paket yap (10 dakika)

1. `src/os/i18nDict.ts` dosyasını aç.
2. `STRINGS` içindeki **çekirdek anahtarları** hedef diline çevirerek yeni bir `Pack` sabiti ekle. Başlangıç için `const de` (çekirdek) veya yeni paketlerden birini (örn. `const nl`) kopyalayıp çevir:

```ts
const ko: Pack = {
  "l.title": "언어 선택",
  "l.sub": "BabelOS는 모든 언어를 말합니다…",
  // ... çekirdek anahtarlar (en az PACKS.de kadar; yeni paketler ~116)
};
```

3. `PACKS` kaydına ekle: `export const PACKS = { ..., ko };`
4. `LOCALES` listesinde dilin zaten var (78 dil listeli).
5. `npm test` — i18n testleri paket sayısını (≥25), yetim/boş anahtarları, çekirdek
   kapsamını ve kaynaktaki tüm `t()` anahtarlarının sözlükte olduğunu doğrular.
6. PR aç — başlık: `i18n: add <dil> pack`.

> İpucu: Tam çeviri istiyorsan AI ile öğrenilmiş çıktıyı temel alabilirsin: Tarayıcı
> konsolunda `localStorage.getItem("babelos.pack.ko")` değerini kopyalayıp insan
> gözüyle düzeltebilirsin. Çekirdek pakette kalan anahtarlar zaten ilk seçimde
> tamamlanır — tam çeviri tamamen çevrimdışı olsun istiyorsan bunu sen ekle.

> İpucu: `desktopStrings.ts` tablosuna da dil kodunu ve her satıra o dile ait karşılığı
> ekleyebilirsin — yoksa masaüstü tablosu (menü/pencere başlıkları vb.) o dilde
> İngilizce kalır.

## Sözlük anahtarları

| Önek | Kapsam |
| --- | --- |
| `l.*` | Dil seçim ekranı |
| `b1..b10` | Çekirdek önyükleme satırları |
| `login.*` | Oturum ekranı |
| `tb.*` | Üst çubuk |
| `spot.*`, `launcher.*` | Hızlı arama ve başlatıcı |
| `m.*` | Sağ-tık bağlam menüsü |
| `n.*` | Bildirimler |
| `p.*` | Güç menüsü / kapanış |
| `set.*`, `menu.*`, `wall.*`, `app.*` | Ayarlar ve masaüstü kabuğu |
| `store.*`, `ext.*`, `files.*`, `br.*` | Mağaza, eklentiler, dosyalar, tarayıcı |
| `asst.*`, `code.*`, `term.*`, `mon.*`, `wx.*`, `wr.*`, `img.*` | Uygulama görünümleri |
| `forge.*`, `iso.*`, `docs.*`, `verify.*` | Fabrika, ISO, El Kitabı, Test Merkezi |

## Tasarım kararları

- **Uygulama içi metinler v0.10'da sözlüğe taşındı** (El Kitabı ve Test Merkezi dahil);
  katalog/manifest **verisi**, onay akışı metinleri, AI istem (prompt) metinleri ve
  os/ log gövdeleri bilinçli olarak dışarıda bırakıldı — bkz. README "Babel Core".
- Babel Zeka asistanı kullanıcının yazdığı dilde otomatik yanıt verir — çeviri gerekmez.
- `desktopStrings` tablosunun sütunları elle çevrilidir; AI öğrenme bu tabloyu çevirmez.
