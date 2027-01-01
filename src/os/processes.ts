/* ------------------------------------------------------------------ *
 *  Ana bilgisayar süreçleri — babeld GET /runtime/processes
 *  (Görev Yöneticisi) ve onaylı SIGTERM ucu POST /runtime/processes/kill.
 *
 *  Salt-okunur envanter belirteç kapılıdır; sonlandırma yalnız yerel
 *  BabelOS oturumundan (Origin: null) ve açık confirm=true ile çalışır.
 *  Sunucu init/babeld/üst süreçleri korumalıdır; burada uydurma yapılmaz:
 *  yanıt gelmezse available=false ve hata dürüstçe döner.
 * ------------------------------------------------------------------ */

import { BABELD_API, apiBase, babeldFetch } from "./babeld";

export interface HostProcess {
  pid: number;
  ppid: number;
  name: string;
  state: string;
  cpuPercent: number;
  rssKb: number;
  memPercent: number;
  user: string;
}

/** Sistem toplamları (performans grafiği kaynağı); bilinmeyen alanlar null. */
export interface HostSystemLoad {
  cpuPercent: number | null;
  memPercent: number | null;
  memTotalKb: number;
  memUsedKb: number;
}

export interface HostProcessReport {
  available: boolean;
  processes: HostProcess[];
  /** Envanterdeki toplam süreç sayısı (sunucu 250 ile sınırlar). */
  total: number;
  /** babeld'in sistem toplamları; eski/eksik yanıtta null (uydurma yapılmaz). */
  system: HostSystemLoad | null;
  error: string | null;
}

const num = (value: unknown, fallback = 0): number =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;
const str = (value: unknown): string => (typeof value === "string" ? value : "");

/** babeld yanıtını HostProcess[]'e çevirir; bozuk satırlar elenir, değerler sıfırın altına inmez. */
export function normalizeBabeldProcesses(payload: unknown): { processes: HostProcess[]; total: number } {
  if (!payload || typeof payload !== "object") return { processes: [], total: 0 };
  const root = payload as Record<string, unknown>;
  const rows = Array.isArray(root.processes) ? root.processes : [];
  const processes: HostProcess[] = [];
  for (const raw of rows) {
    if (!raw || typeof raw !== "object") continue;
    const it = raw as Record<string, unknown>;
    const pid = num(it.pid, 0);
    if (!Number.isInteger(pid) || pid <= 0) continue;
    processes.push({
      pid,
      ppid: Math.max(0, Math.trunc(num(it.ppid, 0))),
      name: str(it.name) || `#${pid}`,
      state: str(it.state) || "?",
      cpuPercent: Math.max(0, num(it.cpuPercent, 0)),
      rssKb: Math.max(0, Math.round(num(it.rssKb, 0))),
      memPercent: Math.max(0, num(it.memPercent, 0)),
      user: str(it.user),
    });
  }
  const declared = Math.trunc(num(root.total, processes.length));
  return { processes, total: Math.max(declared, processes.length) };
}

const pctOrNull = (value: unknown): number | null => {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.min(100, Math.max(0, value));
};

/** babeld `system` alanını HostSystemLoad'a çevirir; en az bir yüzde yoksa null. */
export function normalizeSystemLoad(payload: unknown): HostSystemLoad | null {
  if (!payload || typeof payload !== "object") return null;
  const it = payload as Record<string, unknown>;
  const cpuPercent = pctOrNull(it.cpuPercent);
  const memPercent = pctOrNull(it.memPercent);
  if (cpuPercent === null && memPercent === null) return null;
  return {
    cpuPercent,
    memPercent,
    memTotalKb: Math.max(0, Math.trunc(num(it.memTotalKb, 0))),
    memUsedKb: Math.max(0, Math.trunc(num(it.memUsedKb, 0))),
  };
}

export async function fetchHostProcesses(timeoutMs = 8000): Promise<HostProcessReport> {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await babeldFetch(`${apiBase()}/runtime/processes`, {
      signal: controller?.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as unknown;
    const { processes, total } = normalizeBabeldProcesses(data);
    const systemRaw = data && typeof data === "object" ? (data as Record<string, unknown>).system : undefined;
    return { available: true, processes, total, system: normalizeSystemLoad(systemRaw), error: null };
  } catch (e) {
    return { available: false, processes: [], total: 0, system: null, error: e instanceof Error ? e.message : String(e) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Onaylı süreç sonlandırma (SIGTERM). Sunucu korumaları nihai karardır; hata aynen taşınır. */
export async function terminateHostProcess(pid: number): Promise<{ ok: boolean; error?: string }> {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 10000) : null;
  try {
    const res = await babeldFetch(`${BABELD_API}/runtime/processes/kill`, {
      method: "POST",
      signal: controller?.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pid, confirm: true }),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      return { ok: false, error: data?.error || `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** RSS'i okunaklı MB etiketine çevirir (ör. "21008" KB → "21 MB"). */
export function rssLabel(rssKb: number): string {
  return `${Math.round(Math.max(0, rssKb) / 1024)} MB`;
}

/* Görev Yöneticisi sütun sıralaması: başlığa tıklama durum makinesi + sıralayıcı. */
export type ProcSortKey = "pid" | "name" | "cpu" | "mem";

export interface ProcSort {
  key: ProcSortKey;
  dir: 1 | -1;
}

export const DEFAULT_PROC_SORT: ProcSort = { key: "pid", dir: 1 };

/** Aynı sütuna tıklama yönü çevirir; yeni sütun uygun başlangıç yönüyle açılır
 *  (metin/PID artan, CPU/RAM azalan — en yükseği görmek için). */
export function nextProcSort(cur: ProcSort, key: ProcSortKey): ProcSort {
  if (cur.key !== key) return { key, dir: key === "cpu" || key === "mem" ? -1 : 1 };
  return { key, dir: cur.dir === 1 ? -1 : 1 };
}

/** Listeyi seçili anahtarla sıralar (metinler tr locale ile). Girdi değiştirilmez. */
export function sortProcesses<T>(
  list: readonly T[],
  sort: ProcSort,
  keyOf: (p: T, key: ProcSortKey) => number | string,
): T[] {
  return [...list].sort((a, b) => {
    const va = keyOf(a, sort.key);
    const vb = keyOf(b, sort.key);
    const cmp =
      typeof va === "string" && typeof vb === "string"
        ? va.localeCompare(vb, "tr")
        : Number(va) - Number(vb);
    return cmp * sort.dir;
  });
}
