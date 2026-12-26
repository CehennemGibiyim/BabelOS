/* ------------------------------------------------------------------ *
 *  Performans geçmişi — Monitor grafiği örnekleri (CPU% / bellek%).
 *
 *  Örnekler babeld sistem toplamlarından ya da web demosunda dürüst
 *  örnek değerlerden gelir; bu modül yalnız saklama/istatistik/yol
 *  hesabı yapar. Bilinmeyen seri değeri null taşınır ve o serinin
 *  yolundan atlanır — çizgi uydurma noktalarla tamamlanmaz.
 * ------------------------------------------------------------------ */

export interface PerfSample {
  at: number;
  cpu: number | null;
  mem: number | null;
}

export const PERF_HISTORY_MAX = 60;

const clampPct = (value: number | null): number | null =>
  value === null || !Number.isFinite(value) ? null : Math.min(100, Math.max(0, value));

/** Örneği ekler; üst sınıra taşan en eski örnekler düşer. Girdi dizisi değişmez. */
export function pushPerfSample(samples: readonly PerfSample[], sample: PerfSample, max = PERF_HISTORY_MAX): PerfSample[] {
  const next = [...samples, { at: sample.at, cpu: clampPct(sample.cpu), mem: clampPct(sample.mem) }];
  return next.length > max ? next.slice(next.length - max) : next;
}

export interface PerfStats {
  cpuNow: number | null;
  memNow: number | null;
  cpuAvg: number | null;
  cpuMax: number | null;
  memAvg: number | null;
  memMax: number | null;
}

function seriesStats(values: (number | null)[]): { now: number | null; avg: number | null; max: number | null } {
  const present = values.filter((v): v is number => v !== null);
  if (!present.length) return { now: null, avg: null, max: null };
  return {
    now: present[present.length - 1],
    avg: present.reduce((a, b) => a + b, 0) / present.length,
    max: Math.max(...present),
  };
}

/** Son değer / ortalama / en yüksek özeti; veri yoksa alanlar null. */
export function perfStats(samples: readonly PerfSample[]): PerfStats {
  const cpu = seriesStats(samples.map(s => s.cpu));
  const mem = seriesStats(samples.map(s => s.mem));
  return { cpuNow: cpu.now, memNow: mem.now, cpuAvg: cpu.avg, cpuMax: cpu.max, memAvg: mem.avg, memMax: mem.max };
}

export interface PerfSeriesPath {
  line: string;
  area: string;
}

/**
 * Bir serinin SVG çizgi+alan yolu. X konumu örnek dizinine göre eşit
 * aralıklıdır; null değerler seriden atlanır (bağlantı kurulmaz).
 * En az iki geçerli nokta yoksa boş yol döner.
 */
export function perfSeriesPath(
  samples: readonly PerfSample[],
  key: "cpu" | "mem",
  width: number,
  height: number,
): PerfSeriesPath {
  const points: { x: number; y: number }[] = [];
  samples.forEach((sample, index) => {
    const value = clampPct(sample[key]);
    if (value === null) return;
    const x = samples.length > 1 ? (index / (samples.length - 1)) * width : 0;
    points.push({ x, y: height - (value / 100) * height });
  });
  if (points.length < 2) return { line: "", area: "" };
  const line = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const first = points[0];
  const last = points[points.length - 1];
  const area = `${line} L${last.x.toFixed(1)},${height} L${first.x.toFixed(1)},${height} Z`;
  return { line, area };
}
