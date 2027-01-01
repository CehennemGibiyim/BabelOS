/* ------------------------------------------------------------------ *
 *  Geri sayım sayacı hesapları (tepsi saat baloncuğu).
 *  Kalan süre her an hedef zamandan türetilir; arayüz yalnızca
 *  gösterimi yeniler, sayaç durumu hedef zamandan ibarettir.
 * ------------------------------------------------------------------ */

/** Hedef zamana kalan milisaniye (negatif asla dönmez). */
export function remainingMs(endsAt: number, now: number): number {
  return Math.max(0, endsAt - now);
}

/** Dakika girdisini 1–999 aralığına kıskaçlar; geçersizse 5. */
export function clampTimerMinutes(value: number): number {
  if (!Number.isFinite(value)) return 5;
  return Math.min(999, Math.max(1, Math.floor(value)));
}

function formatTotalSec(totalSec: number): string {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/**
 * Kalan süreyi "SS:dd" (bir saatten uzunsa "s:dd:ss") gösterir.
 * Saniye yukarı yuvarlanır: sayaç 1:00'da başlar, son saniyede 0:01 görünür.
 */
export function formatCountdown(ms: number): string {
  return formatTotalSec(Math.ceil(Math.max(0, ms) / 1000));
}

/** Tur zaman damgalarından her turun süresini çıkarır (azalan ardışık değer 0'a kıskaçlanır). */
export function lapDurations(laps: readonly number[]): number[] {
  return laps.map((lap, i) => (i === 0 ? Math.max(0, lap) : Math.max(0, lap - laps[i - 1])));
}

/** Geçen süreyi aynı biçime gösterir; saniye aşağı yuvarlanır (kronometre). */
export function formatElapsed(ms: number): string {
  return formatTotalSec(Math.floor(Math.max(0, ms) / 1000));
}

/** Geri sayımda tek tıkla başlatılan hazır süreler (dakika). */
export const TIMER_PRESETS = [1, 5, 10, 15] as const;
