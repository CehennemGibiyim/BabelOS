/* ------------------------------------------------------------------ *
 *  Saatlik sıcaklık çıkarma: Open-Meteo `hourly` dizilerinden
 *  verilen andan itibaren `count` saatlik noktayı seçer.
 *  Zamanlar yereldir ("2026-12-30T14:00"); karşılaştırma saat
 *  anahtarıyla (ilk 13 karakter) yapılır, saat dilimi gerekmez.
 * ------------------------------------------------------------------ */

export interface HourPoint {
  time: string;
  hour: number;
  temp: number;
}

const pad2 = (n: number) => String(n).padStart(2, "0");

function hourKeyOf(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}`;
}

/** `from` saatinden (dahil) itibaren en fazla `count` saatlik nokta. */
export function nextHours(
  times: readonly (number | string)[],
  temps: readonly (number | string)[],
  from: Date,
  count = 24,
): HourPoint[] {
  const fromKey = hourKeyOf(from);
  const out: HourPoint[] = [];
  const n = Math.min(times.length, temps.length);
  for (let i = 0; i < n && out.length < count; i++) {
    const time = String(times[i]);
    if (time.slice(0, 13) < fromKey) continue;
    const temp = Number(temps[i]);
    if (!Number.isFinite(temp)) continue;
    out.push({ time, hour: Number(time.slice(11, 13)), temp });
  }
  return out;
}

/** Sıcaklığı [min,max] aralığında 0–1 kesrine çevirir (aralık yoksa 0,5). */
export function tempFraction(temp: number, min: number, max: number): number {
  if (!(max > min)) return 0.5;
  return Math.min(1, Math.max(0, (temp - min) / (max - min)));
}

/** Saati "SS:00" olarak gösterir. */
export function hourLabel(hour: number): string {
  return `${pad2(hour)}:00`;
}

export type TempUnit = "C" | "F";

/** Celsius değeri hedef birime çevirir (F = C×9/5 + 32). */
export function convertTemp(celsius: number, unit: TempUnit): number {
  return unit === "F" ? (celsius * 9) / 5 + 32 : celsius;
}

/** Ekran biçimi: yuvarlanmış tam değer ve derece işareti ("23°"). */
export function formatTemp(celsius: number, unit: TempUnit): string {
  return `${Math.round(convertTemp(celsius, unit))}°`;
}
