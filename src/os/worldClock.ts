/* ------------------------------------------------------------------ *
 *  Dünya saatleri — tepsi takviminin altındaki şehir saatleri.
 *
 *  Şehir listesi sabittir (IANA dilim adlarıyla); saat biçimi ve gün
 *  farkı Intl üzerinden hesaplanır. Gün farkı iki dilim arasında
 *  parametrik hesaplanır: saat dilimi farkı gün sınırını aşıyorsa
 *  şehir "yarın"/"dün" olarak etiketlenir.
 * ------------------------------------------------------------------ */

export interface WorldCity {
  id: string;
  tz: string;
}

/** Baloncukta sıralı gösterilen ön tanımlı şehirler. */
export const WORLD_CITIES: WorldCity[] = [
  { id: "istanbul", tz: "Europe/Istanbul" },
  { id: "london", tz: "Europe/London" },
  { id: "berlin", tz: "Europe/Berlin" },
  { id: "newyork", tz: "America/New_York" },
  { id: "losangeles", tz: "America/Los_Angeles" },
  { id: "dubai", tz: "Asia/Dubai" },
  { id: "tokyo", tz: "Asia/Tokyo" },
  { id: "sydney", tz: "Australia/Sydney" },
];

/** Şehrin yerel saat biçimi (saat:dakika, dile göre). */
export function formatCityTime(tz: string, date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", timeZone: tz }).format(date);
}

/** Dilimdeki takvim günü (YYYY-MM-DD). */
export function cityDateString(tz: string, date: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

/**
 * `toTz` dilimindeki tarihin `fromTz` dilimindekine göre gün farkı
 * (-1 dün, 0 bugün, +1 yarın). UTC tabanlı gün sayısı farkıyla.
 */
export function dayOffsetBetween(fromTz: string, toTz: string, date: Date): number {
  const toUtcDays = (s: string) => {
    const [y, m, d] = s.split("-").map(Number);
    return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
  };
  return toUtcDays(cityDateString(toTz, date)) - toUtcDays(cityDateString(fromTz, date));
}
