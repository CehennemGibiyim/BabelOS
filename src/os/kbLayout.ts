/* ------------------------------------------------------------------ *
 *  BabelOS · Dil → XKB klavye düzeni eşlemesi
 *  Arayüz dili değişince ayarlardaki `kbLayout` bu eşlemeye göre
 *  otomatik güncellenir (store.patchSettings). ISO kurulumu düzeni
 *  Hyprland'e `input { kb_layout = … }` olarak yazar; tarayıcı
 *  demo girişi etkilemez. Sunucu tarafı xkb kodları kullanılır.
 * ------------------------------------------------------------------ */

/** Sunucu tarafı xkb düzeni kodları (ör. `setxkbmap tr`). */
const LAYOUTS: Record<string, string> = {
  tr: "tr", en: "us", de: "de", fr: "fr", es: "es", pt: "pt", it: "it",
  ru: "ru", ar: "ara", zh: "cn", ja: "jp", uk: "ua", pl: "pl", cs: "cs",
  sk: "sk", sv: "se", da: "dk", no: "no", fi: "fi", hu: "hu", ro: "ro",
  bg: "bg", el: "gr", nl: "nl", id: "us", vi: "us", th: "th", ko: "kr",
  he: "il", fa: "ir", ur: "pk", sr: "sr", hr: "hr", sl: "si", cy: "gb",
  ga: "ie", is: "is", ca: "ca", eu: "eu", sq: "al", mk: "mk", ka: "ge",
  hy: "am", az: "az", kk: "kz", uz: "uz", mn: "mn", et: "ee", lv: "lv",
  lt: "lt", hi: "in", bn: "in", ta: "in", te: "in", ml: "in", kn: "in",
  pa: "in", gu: "in", mr: "in", ne: "in", si: "lk", my: "mm", am: "et",
  af: "za", gl: "es", bs: "us",
};

/** Dil kodu → xkb düzeni. Eşleşmeyen diller için güvenli Latin düzeni (us). */
export function layoutFor(locale: string): string {
  return LAYOUTS[locale] ?? "us";
}

/** Ayarlar → Klavye düzeni seçicisinde sunulan düzenler (özgün adlar). */
export const KB_LAYOUT_CHOICES: ReadonlyArray<{ code: string; label: string }> = [
  { code: "tr", label: "Türkçe (Q)" },
  { code: "us", label: "English (US)" },
  { code: "gb", label: "English (UK)" },
  { code: "de", label: "Deutsch (QWERTZ)" },
  { code: "fr", label: "Français (AZERTY)" },
  { code: "es", label: "Español" },
  { code: "pt", label: "Português" },
  { code: "it", label: "Italiano" },
  { code: "ru", label: "Русский" },
  { code: "ua", label: "Українська" },
  { code: "pl", label: "Polski" },
  { code: "cs", label: "Čeština" },
  { code: "sk", label: "Slovenčina" },
  { code: "se", label: "Svenska" },
  { code: "dk", label: "Dansk" },
  { code: "no", label: "Norsk" },
  { code: "fi", label: "Suomi" },
  { code: "hu", label: "Magyar" },
  { code: "ro", label: "Română" },
  { code: "bg", label: "Български" },
  { code: "gr", label: "Ελληνικά" },
  { code: "nl", label: "Nederlands" },
  { code: "th", label: "ไทย" },
  { code: "kr", label: "한국어" },
  { code: "jp", label: "日本語" },
  { code: "cn", label: "中文" },
  { code: "il", label: "עברית" },
  { code: "ara", label: "العربية" },
  { code: "ir", label: "فارسی" },
  { code: "in", label: "हिन्दी / भारतीय" },
  { code: "ge", label: "ქართული" },
  { code: "am", label: "Հայերեն" },
  { code: "is", label: "Íslenska" },
  { code: "ie", label: "Gaeilge" },
];
