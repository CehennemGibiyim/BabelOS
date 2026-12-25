/* ------------------------------------------------------------------ *
 *  Ana bilgisayar güncelleme denetimi — babeld GET /runtime/update
 *  + POST /runtime/update/check (babelos-update check).
 *  Durum, zamanlayıcının (günlük timer) yazdığı durum dosyasından
 *  okunur; babeld ağ denetimi yapmaz. Araç yoksa available=false ve
 *  hata dürüstçe döner. Web demosunda babeld yoktur.
 * ------------------------------------------------------------------ */

import { apiBase, babeldFetch } from "./babeld";

export type UpdateFrequency = "6h" | "daily" | "weekly" | "off";

export interface HostUpdateReport {
  available: boolean;
  /** Son denetimin epoch saniyesi; hiç denetlenmediyse null. */
  checkedAt: number | null;
  /** Bekleyen paket güncelleme sayısı; bilinmiyorsa null. */
  upgradable: number | null;
  timerEnabled: boolean;
  /** Zamanlanmış denetimin sıklığı; okunamıyorsa "unknown". */
  frequency: UpdateFrequency | "unknown";
  error: string | null;
}

const str = (value: unknown): string => (typeof value === "string" ? value : "");
const intOrNull = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.trunc(value) : null;

/** babeld yanıtını güncelleme raporuna çevirir; bozuk alanlar null'a düşer. */
export function normalizeBabeldUpdate(payload: unknown): HostUpdateReport {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { available: false, checkedAt: null, upgradable: null, timerEnabled: false, frequency: "unknown", error: "unavailable" };
  }
  const root = payload as Record<string, unknown>;
  const available = root.available === true;
  const upgradable =
    typeof root.upgradable === "number" && Number.isFinite(root.upgradable) && root.upgradable >= 0
      ? Math.trunc(root.upgradable)
      : null;
  return {
    available,
    checkedAt: available ? intOrNull(root.checkedAt) : null,
    upgradable: available ? upgradable : null,
    timerEnabled: available && root.timerEnabled === true,
    frequency: !available ? "unknown" : (root.frequency === "6h" || root.frequency === "daily" || root.frequency === "weekly" || root.frequency === "off" ? root.frequency : "unknown"),
    error: available ? null : str(root.error) || "unavailable",
  };
}

export async function fetchBabeldUpdate(timeoutMs = 8000): Promise<HostUpdateReport> {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await babeldFetch(`${apiBase()}/runtime/update`, {
      signal: controller?.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return normalizeBabeldUpdate((await res.json()) as unknown);
  } catch (e) {
    return { available: false, checkedAt: null, upgradable: null, timerEnabled: false, frequency: "unknown", error: e instanceof Error ? e.message : String(e) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Şimdi denetle: babelos-update check çalıştırır ve taze durumu döner. */
export async function runBabeldUpdateCheck(timeoutMs = 40000): Promise<{ ok: boolean; report?: HostUpdateReport; error?: string }> {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await babeldFetch(`${apiBase()}/runtime/update/check`, {
      method: "POST",
      signal: controller?.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm: true }),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      return { ok: false, error: data?.error || `HTTP ${res.status}` };
    }
    return { ok: true, report: normalizeBabeldUpdate((await res.json()) as unknown) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Son bildirimde esas alınan denetim zamanı (yerel depolama anahtarı). */
export const UPDATE_NOTIFIED_KEY = "babelos-update-notified-checkedAt";

/**
 * Masaüstü bildirimi kararı: denetim geçen seferden yeniyse ve bekleyen
 * paket varsa bir kez bildirilir. Aynı denetim tekrarlandıkça sessiz kalır.
 */
export function shouldNotifyUpdate(report: HostUpdateReport, lastNotifiedCheckedAt: number): boolean {
  return report.available
    && report.checkedAt != null && report.checkedAt > lastNotifiedCheckedAt
    && report.upgradable != null && report.upgradable > 0;
}

/** Bildirilen son denetim zamanı; depo yoksa/bozuksa 0. */
export function readNotifiedCheckedAt(): number {
  try { return Number(localStorage.getItem(UPDATE_NOTIFIED_KEY)) || 0; } catch { return 0; }
}

/** Denetim zamanını bildirildi olarak işaretler (depo yoksa sessizce geçer). */
export function markNotifiedCheckedAt(checkedAt: number): void {
  try { localStorage.setItem(UPDATE_NOTIFIED_KEY, String(checkedAt)); } catch { /* yoksay */ }
}

/** Denetim sıklığını ayarlar (timer birimi sabit şablonlarla güncellenir). */
export async function setBabeldUpdateFrequency(
  frequency: UpdateFrequency,
  timeoutMs = 30000,
): Promise<{ ok: boolean; report?: HostUpdateReport; error?: string }> {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await babeldFetch(`${apiBase()}/runtime/update/frequency`, {
      method: "POST",
      signal: controller?.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ frequency, confirm: true }),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      return { ok: false, error: data?.error || `HTTP ${res.status}` };
    }
    return { ok: true, report: normalizeBabeldUpdate((await res.json()) as unknown) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
