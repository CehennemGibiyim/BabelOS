import { askJSON } from "./ai";
import { desktopStrings } from "./desktopStrings";
import { useOS } from "./store";
export { STRINGS, en, PACKS } from "./i18nDict";
export type { Pack } from "./i18nDict";
import { STRINGS, en, PACKS, type Pack } from "./i18nDict";


/* ------------------------------------------------------------------ *
 *  BabelOS · Babel Core (dil motoru)
 *  - 11 yerleşik paket (elle çevrilmiş, çevrimdışı çalışır)
 *  - Diğer ~60 dil: seçildiğinde çekirdek sözlüğü yapay zeka ile
 *    çevirir, localStorage'a kaydeder ve bir daha sormaz.
 *  - Hiç ağ yoksa İngilizce pakete düşülür; sistem hiçbir dilde ölmez.
 * ------------------------------------------------------------------ */

for (const [code, pack] of Object.entries(PACKS)) {
  Object.assign(pack, desktopStrings(code), { "app.assistant": pack["tb.assistant"], "app.terminal": pack["tb.terminal"] });
}
export const CURATED = Object.keys(PACKS);
export const RTL = new Set(["ar", "fa", "he", "ur", "ps", "sd", "yi"]);

/** Dünyadaki bilinen diller — açılış seçim ekranı. */
export const LOCALES: { code: string; name: string; region?: string }[] = [
  { code: "tr", name: "Türkçe" }, { code: "en", name: "English" }, { code: "de", name: "Deutsch" },
  { code: "fr", name: "Français" }, { code: "es", name: "Español" }, { code: "pt", name: "Português" },
  { code: "it", name: "Italiano" }, { code: "nl", name: "Nederlands" }, { code: "pl", name: "Polski" },
  { code: "ru", name: "Русский" }, { code: "uk", name: "Українська" }, { code: "cs", name: "Čeština" },
  { code: "sk", name: "Slovenčina" }, { code: "hu", name: "Magyar" }, { code: "ro", name: "Română" },
  { code: "bg", name: "Български" }, { code: "el", name: "Ελληνικά" }, { code: "sv", name: "Svenska" },
  { code: "no", name: "Norsk" }, { code: "da", name: "Dansk" }, { code: "fi", name: "Suomi" },
  { code: "et", name: "Eesti" }, { code: "lv", name: "Latviešu" }, { code: "lt", name: "Lietuvių" },
  { code: "ar", name: "العربية" }, { code: "fa", name: "فارسی" }, { code: "he", name: "עברית" },
  { code: "ur", name: "اردو" }, { code: "hi", name: "हिन्दी" }, { code: "bn", name: "বাংলা" },
  { code: "ta", name: "தமிழ்" }, { code: "te", name: "తెలుగు" }, { code: "mr", name: "मराठी" },
  { code: "pa", name: "ਪੰਜਾਬੀ" }, { code: "gu", name: "ગુજરાતી" }, { code: "kn", name: "ಕನ್ನಡ" },
  { code: "ml", name: "മലയാളം" }, { code: "si", name: "සිංහල" }, { code: "ne", name: "नेपाली" },
  { code: "zh", name: "中文" }, { code: "ja", name: "日本語" }, { code: "ko", name: "한국어" },
  { code: "vi", name: "Tiếng Việt" }, { code: "th", name: "ไทย" }, { code: "lo", name: "ລາວ" },
  { code: "km", name: "ខ្មែរ" }, { code: "my", name: "မြန်မာ" }, { code: "id", name: "Bahasa Indonesia" },
  { code: "ms", name: "Bahasa Melayu" }, { code: "fil", name: "Filipino" }, { code: "sw", name: "Kiswahili" },
  { code: "am", name: "አማርኛ" }, { code: "ha", name: "Hausa" }, { code: "yo", name: "Yorùbá" },
  { code: "ig", name: "Igbo" }, { code: "zu", name: "isiZulu" }, { code: "af", name: "Afrikaans" },
  { code: "sq", name: "Shqip" }, { code: "sr", name: "Српски" }, { code: "hr", name: "Hrvatski" },
  { code: "bs", name: "Bosanski" }, { code: "mk", name: "Македонски" }, { code: "sl", name: "Slovenščina" },
  { code: "ka", name: "ქართული" }, { code: "hy", name: "Հայերեն" }, { code: "az", name: "Azərbaycanca" },
  { code: "kk", name: "Қазақша" }, { code: "uz", name: "Oʻzbekcha" }, { code: "mn", name: "Монгол" },
  { code: "ky", name: "Кыргызча" }, { code: "tg", name: "Тоҷикӣ" }, { code: "tk", name: "Türkmençe" },
  { code: "cy", name: "Cymraeg" }, { code: "ga", name: "Gaeilge" }, { code: "eu", name: "Euskara" },
  { code: "ca", name: "Català" }, { code: "gl", name: "Galego" }, { code: "is", name: "Íslenska" },
];

/* ------------------------- öğrenilmiş paketler ------------------------- */

const learned: Record<string, Pack> = {};

function cacheKey(code: string) {
  return `babelos.pack.${code}`;
}

// Daha önce öğrenilenleri açılışta yükle
for (const code of LOCALES.map((l) => l.code)) {
  try {
    const raw = localStorage.getItem(cacheKey(code));
    if (raw) learned[code] = JSON.parse(raw) as Pack;
  } catch {
    /* yoksay */
  }
}

export function isLearned(code: string) {
  return Boolean(learned[code]);
}

/**
 * Çekirdek, sözlüğü yapay zeka ile hedef dile çevirir ve kalıcı olarak saklar.
 * Başarısız olursa `false` döner (İngilizce pakete düşülür).
 */
export async function learnLocale(code: string): Promise<boolean> {
  const locale = LOCALES.find((l) => l.code === code);
  if (!locale || PACKS[code]) return true;
  const cfg = useOS.getState().settings.ai;
  try {
    const dict = await askJSON<Pack>(
      cfg,
      `Sen BabelOS dil motorusun. Verilen Türkçe arayüz sözlüğünü "${locale.name}" (${code}) diline doğal ve doğru biçimde çevir. Anahtarları BİREBİR koru, yeni anahtar ekleme, hiçbir anahtarı atlama.`,
      `Bu sözlüğü ${locale.name} diline çevir:\n${JSON.stringify(STRINGS)}`,
    );
    if (!dict || !dict["l.title"]) return false;
    learned[code] = dict;
    try {
      localStorage.setItem(cacheKey(code), JSON.stringify(dict));
    } catch {
      /* kota */
    }
    useOS.getState().addLog("ai", `babel-core: "${locale.name}" dili öğrenildi ve önbelleğe alındı`);
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------- t() ------------------------------- */

/** `{ad}` biçimindeki yer tutucuları `vars` ile değiştirir (verilmezse metin aynen kalır). */
export function tt(locale: string, key: string, vars?: Record<string, string | number>): string {
  const raw = learned[locale]?.[key] ?? PACKS[locale]?.[key] ?? en[key] ?? STRINGS[key] ?? key;
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (m, name) => (name in vars ? String(vars[name]) : m));
}

export function useT() {
  const locale = useOS((s) => s.settings.locale);
  return (key: string, vars?: Record<string, string | number>) => tt(locale, key, vars);
}

export function isRtl(code: string) {
  return RTL.has(code);
}
