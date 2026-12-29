/* ------------------------------------------------------------------ *
 *  Ay takvimi hesapları (tepsi saat baloncuğu).
 *
 *  Izgara Pazartesi/Pazar başlangıçlı olabilir; başlangıç günü
 *  dilin Intl hafta bilgisine göre seçilir (Intl firstDay ISO
 *  numaralıdır: 1=Pazartesi … 7=Pazar; JS getDay'e %7 ile çevrilir).
 * ------------------------------------------------------------------ */

export interface CalCell {
  y: number;
  /** 0-11 */
  m: number;
  d: number;
}

/** Ayı delta kadar kaydırır (yıl taşmaları dahil). */
export function addMonths(year: number, month: number, delta: number): { year: number; month: number } {
  const total = year * 12 + month + delta;
  return { year: Math.floor(total / 12), month: ((total % 12) + 12) % 12 };
}

/**
 * Dilin haftabaşı günü (0=Pazar … 6=Cumartesi); bilinmezse Pazartesi.
 * `weekInfo` yeni V8/Node sürümlerinde kaldırıldı; yoksa bilinen
 * diller için küçük yedek tabloya düşülür (bölge kuralı baskındır).
 */
const WEEK_START_BY_LANGUAGE: Record<string, number> = { en: 0, ar: 6, fa: 6 };
const WEEK_START_BY_REGION: Record<string, number> = { GB: 1, AU: 1 };

export function weekStartForLocale(locale: string): number {
  try {
    const loc = new Intl.Locale(locale);
    const first = (loc as Intl.Locale & { weekInfo?: { firstDay?: number } }).weekInfo?.firstDay;
    if (typeof first === "number" && first >= 1 && first <= 7) return first % 7;
    if (loc.region && WEEK_START_BY_REGION[loc.region] !== undefined) return WEEK_START_BY_REGION[loc.region];
    return WEEK_START_BY_LANGUAGE[loc.language] ?? 1;
  } catch {
    return 1;
  }
}

/** Ay ızgarası: her satır 7 hücre (haftabaşı `weekStart` ile başlar). */
export function monthGrid(year: number, month: number, weekStart: number): (CalCell | null)[][] {
  const offset = (new Date(year, month, 1).getDay() - weekStart + 7) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (CalCell | null)[] = [];
  for (let i = 0; i < offset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push({ y: year, m: month, d });
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (CalCell | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export function isSameDay(cell: CalCell, date: Date): boolean {
  return cell.y === date.getFullYear() && cell.m === date.getMonth() && cell.d === date.getDate();
}

/** Günü delta kadar kaydırır (ay/yıl sınırları dahil). */
export function addDays(cell: CalCell, delta: number): CalCell {
  const d = new Date(cell.y, cell.m, cell.d + delta);
  return { y: d.getFullYear(), m: d.getMonth(), d: d.getDate() };
}

/**
 * Verilen günün bulunduğu haftanın 7 günü (hafta başıyla başlar).
 * Ay/yıl sınırlarını aşan günler gerçek tarihlerdir (ızgaradaki null'lar gibi boş bırakılmaz).
 */
export function weekRange(cell: CalCell, weekStart: number): CalCell[] {
  const shift = (new Date(cell.y, cell.m, cell.d).getDay() - weekStart + 7) % 7;
  const start = addDays(cell, -shift);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** Yılı delta kadar kaydırır; 29 Şubat artık olmayan yılda 28 Şubat'a kıskaçlanır. */
export function addYearsClamped(cell: CalCell, delta: number): CalCell {
  const y = cell.y + delta;
  const last = new Date(y, cell.m + 1, 0).getDate();
  return { y, m: cell.m, d: Math.min(cell.d, last) };
}

/** Aynı gün numarasını hedef aya taşır; ay kısaysa son güne kıskaçlanır (31 Oca → 28 Şub). */
function addMonthsClamped(cell: CalCell, delta: number): CalCell {
  const t = addMonths(cell.y, cell.m, delta);
  const last = new Date(t.year, t.month + 1, 0).getDate();
  return { y: t.year, m: t.month, d: Math.min(cell.d, last) };
}

export type CalendarNavKey =
  | "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown"
  | "Home" | "End" | "PageUp" | "PageDown";

/**
 * Klavye gezinme hedefi: oklar gün/hafta, Home/End haftabaşı/sonu,
 * PageUp/PageDown ay kaydırır. Tanınmayan tuş → null.
 */
export function calendarNavTarget(cell: CalCell, key: string, weekStart: number): CalCell | null {
  switch (key) {
    case "ArrowLeft": return addDays(cell, -1);
    case "ArrowRight": return addDays(cell, 1);
    case "ArrowUp": return addDays(cell, -7);
    case "ArrowDown": return addDays(cell, 7);
    case "Home": return weekRange(cell, weekStart)[0];
    case "End": return weekRange(cell, weekStart)[6];
    case "PageUp": return addMonthsClamped(cell, -1);
    case "PageDown": return addMonthsClamped(cell, 1);
    default: return null;
  }
}
