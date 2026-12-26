/* ------------------------------------------------------------------ *
 *  Başlangıç uygulamaları — babeld GET /runtime/startup ve
 *  POST /runtime/startup/toggle (Görev Yöneticisi Başlangıç bölümü).
 *
 *  Liste ev dizinindeki autostart kayıtlarından gelir; etkin/devre
 *  dışı durumu sunucuda dosya adıyla (.desktop / .desktop.disabled)
 *  tutulur. Değiştirme yalnız yerel BabelOS oturumundan (Origin:
 *  null) ve açık confirm=true ile çalışır. Web demosunda babeld
 *  yoktur — uydurma kayıt üretilmez, available=false döner.
 * ------------------------------------------------------------------ */

import { BABELD_API, apiBase, babeldFetch } from "./babeld";

export interface StartupEntry {
  /** Dosya adı (ör. "ornek.desktop" / "ornek.desktop.disabled"). */
  id: string;
  name: string;
  exec: string;
  icon: string;
  enabled: boolean;
}

export interface StartupReport {
  available: boolean;
  entries: StartupEntry[];
  error: string | null;
}

const str = (value: unknown): string => (typeof value === "string" ? value : "");

/** babeld yanıtını StartupEntry[]'e çevirir; id/ad içermeyen satırlar elenir. */
export function normalizeStartup(payload: unknown): StartupEntry[] {
  if (!payload || typeof payload !== "object") return [];
  const rows = (payload as Record<string, unknown>).entries;
  if (!Array.isArray(rows)) return [];
  const out: StartupEntry[] = [];
  for (const raw of rows) {
    if (!raw || typeof raw !== "object") continue;
    const it = raw as Record<string, unknown>;
    const id = str(it.id);
    const name = str(it.name);
    if (!id || !name) continue;
    out.push({
      id,
      name,
      exec: str(it.exec),
      icon: str(it.icon),
      enabled: it.enabled === true,
    });
  }
  return out;
}

export async function fetchStartupEntries(timeoutMs = 8000): Promise<StartupReport> {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await babeldFetch(`${apiBase()}/runtime/startup`, {
      signal: controller?.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as unknown;
    return { available: true, entries: normalizeStartup(data), error: null };
  } catch (e) {
    return { available: false, entries: [], error: e instanceof Error ? e.message : String(e) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Kaydı etkinleştirir/devre dışı bırakır. Sunucu korumaları nihai karardır; hata aynen taşınır. */
export async function setStartupEnabled(id: string, enabled: boolean): Promise<{ ok: boolean; error?: string }> {
  if (typeof window !== "undefined" && window.location.protocol !== "file:") {
    return { ok: false, error: "Başlangıç uygulamaları yalnız BabelOS masaüstünde değiştirilebilir." };
  }
  try {
    const response = await babeldFetch(`${BABELD_API}/runtime/startup/toggle`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, enabled, confirm: true }),
      signal: AbortSignal.timeout(10000),
    });
    if (response.ok) return { ok: true };
    const result = (await response.json().catch(() => ({}))) as { error?: string };
    return { ok: false, error: result.error || `HTTP ${response.status}` };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Yerel BabelOS servisine erişilemiyor" };
  }
}
