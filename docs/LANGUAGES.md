# BabelOS · Dil Sistemi (babel-core)

BabelOS'un temel vaadi: **dünyadaki her dilde çalışmak.**

## Nasıl çalışır

Web demosu doğrudan canlı masaüstünde başlar. Dil menüsü üst çubuktadır. Aşağıdaki tam açılış dizisi için adresi `#boot` ile aç veya güç menüsünden yeniden başlat.

```
Açılış → BIOS → Dil seçimi (70+ dil)
                 │
                 ├─ Yerleşik paket var mı? → Evet → çevrimdışı kullan
                 │
                 └─ Hayır → babel-core devreye girer:
                            1. Arayüz sözlüğünü (STRINGS) AI'a gönderir
                            2. Hedef dile çevirtir
                            3. localStorage'a kaydeder → bir daha sormaz
                            4. Ağ yoksa İngilizce pakete düşer (sistem ölmez)
```

- **Yerleşik (curated) paketler** — elle çevrilmiş, çevrimdışı çalışır: `tr, en, de, fr, es, ru, ar, zh, ja, pt, it`
- **AI ile öğrenilenler** — diğer ~60 dil, ilk seçimde öğrenilir ve önbelleklenir
- **RTL desteği** — `ar, fa, he, ur` ve benzerleri için yön otomatik döner
- Sözlük kaynağı: `src/os/i18n.ts` → `STRINGS` (Türkçe taban)
- Canlı masaüstü, menüler ve simgeler: `src/os/desktopStrings.ts`. Yeni yerleşik paket için dil kodunu ve her satıra o dile ait karşılığı ekle.

## Kendi dilini yerleşik paket yap (10 dakika)

1. `src/os/i18n.ts` dosyasını aç.
2. `STRINGS` içindeki anahtarları hedef diline çevirerek yeni bir `Pack` sabiti ekle:

```ts
const ko: Pack = {
  "l.title": "언어 선택",
  "l.sub": "BabelOS는 모든 언어를 말합니다…",
  // ... tüm anahtarlar
};
```

3. `PACKS` kaydına ekle: `export const PACKS = { ..., ko };`
4. `LOCALES` listesinde dilin zaten var (70+ dil listeli).
5. PR aç — başlık: `i18n: add <dil> pack`.

> İpucu: AI ile öğrenilmiş bir paketin çıktısını temel almak için Tarayıcı konsolunda
> `localStorage.getItem("babelos.pack.ko")` değerini kopyalayabilir, sonra insan gözüyle düzeltebilirsin.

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
| `set.*` | Ayarlar |

## Tasarım kararları

- Uygulama içi uzun metinler (El Kitabı, Test Merkezi açıklamaları) kasıtlı olarak sözlük dışı:
  bunlar içerik, arayüz değil. v0.10'da kademeli taşınacak.
- Babel Zeka asistanı kullanıcının yazdığı dilde otomatik yanıt verir — çeviri gerekmez.
