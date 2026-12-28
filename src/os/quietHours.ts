/* ------------------------------------------------------------------ *
 *  Sessiz saatler — zamanlanmış sessiz mod.
 *
 *  Manuel sessiz bayrağına ek olarak gün içinde bir aralık
 *  (örn. 22:00–07:00) boyunca bildirim balkonları otomatik susturulur.
 *  Aralık gece yarısını aşabilir; başlangıç == bitiş "kapalı" sayılır
 *  (24 saat sessiz sürprizini önler). Saatler dakika cinsinden tutulur.
 * ------------------------------------------------------------------ */

/** "HH:MM" dizgisini gün içi dakikasına çevirir; geçersizse null. */
export function parseTimeToMinutes(s: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

/** Gün içi dakikasını "HH:MM" dizgisine çevirir (0–1439 zorlanır). */
export function formatMinutesToTime(min: number): string {
  const m = ((Math.floor(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/**
 * `t` dakikası [start, end) aralığında mı? Başlangıç dahil, bitiş hariç.
 * start > end ise aralık gece yarısını aşar (örn. 22:00–07:00).
 * start === end ise aralık kapalıdır (false).
 */
export function isWithinQuietHours(startMin: number, endMin: number, date: Date): boolean {
  if (startMin === endMin) return false;
  const t = date.getHours() * 60 + date.getMinutes();
  return startMin < endMin
    ? t >= startMin && t < endMin
    : t >= startMin || t < endMin;
}

export interface QuietSettingsLike {
  quietNotifications?: boolean;
  quietHoursEnabled?: boolean;
  quietStartMin?: number;
  quietEndMin?: number;
}

/**
 * Efektif sessizlik: manuel bayrak ya da etkin sessiz saat aralığı.
 * Varsayılan aralık 22:00–07:00.
 */
export function isQuietNow(settings: QuietSettingsLike, date: Date): boolean {
  if (settings.quietNotifications === true) return true;
  if (settings.quietHoursEnabled !== true) return false;
  return isWithinQuietHours(settings.quietStartMin ?? 22 * 60, settings.quietEndMin ?? 7 * 60, date);
}
