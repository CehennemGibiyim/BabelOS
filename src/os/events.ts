/* ------------------------------------------------------------------ *
 *  Sistem olayları — babeld GET /runtime/events (systemd journal).
 *  Salt-okunur envanter belirteç kapılıdır; journal yoksa available=false
 *  ve hata dürüstçe döner — uydurma kayıt üretilmez.
 * ------------------------------------------------------------------ */

import { apiBase, babeldFetch } from "./babeld";

export type EventLevel = "err" | "warn" | "info" | "debug";

export interface SystemEvent {
  /** Milisaniye zaman damgası (0 = bilinmiyor). */
  ts: number;
  level: EventLevel;
  unit: string;
  message: string;
}

export interface EventsReport {
  available: boolean;
  events: SystemEvent[];
  error: string | null;
}

const LEVELS: EventLevel[] = ["err", "warn", "info", "debug"];
const num = (value: unknown, fallback = 0): number =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;
const str = (value: unknown): string => (typeof value === "string" ? value : "");

function levelOf(it: Record<string, unknown>): EventLevel {
  const raw = str(it.level);
  if ((LEVELS as string[]).includes(raw)) return raw as EventLevel;
  const priority = num(it.priority, 6);
  return priority <= 3 ? "err" : priority === 4 ? "warn" : priority === 7 ? "debug" : "info";
}

/** babeld yanıtını olay listesine çevirir; iletisi olmayan satırlar elenir. */
export function normalizeBabeldEvents(payload: unknown): EventsReport {
  if (!payload || typeof payload !== "object") return { available: false, events: [], error: "unavailable" };
  const root = payload as Record<string, unknown>;
  const available = root.available === true;
  const rows = Array.isArray(root.events) ? root.events : [];
  const events: SystemEvent[] = [];
  if (available) {
    for (const raw of rows) {
      if (!raw || typeof raw !== "object") continue;
      const it = raw as Record<string, unknown>;
      const message = str(it.message);
      if (!message) continue;
      events.push({
        ts: Math.max(0, Math.trunc(num(it.ts, 0))),
        level: levelOf(it),
        unit: str(it.unit),
        message,
      });
    }
  }
  return { available, events, error: available ? null : str(root.error) || "unavailable" };
}

export async function fetchBabeldEvents(timeoutMs = 8000): Promise<EventsReport> {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await babeldFetch(`${apiBase()}/runtime/events`, {
      signal: controller?.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as unknown;
    return normalizeBabeldEvents(data);
  } catch (e) {
    return { available: false, events: [], error: e instanceof Error ? e.message : String(e) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
