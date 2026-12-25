/* ------------------------------------------------------------------ *
 *  Ana bilgisayar ses durumu — babeld GET /runtime/audio (pactl)
 *  + ses düzeyi/sessiz/varsayılan eylemleri.
 *  pactl yoksa available=false ve hata dürüstçe döner —
 *  uydurma aygıt/düzey üretilmez. Web demosunda babeld yoktur.
 * ------------------------------------------------------------------ */

import { apiBase, babeldFetch } from "./babeld";

export type AudioKind = "sink" | "source";

export interface AudioEndpoint {
  name: string;
  /** Yüzde 0-150 aralığında ham değer; bilinmiyorsa null. */
  volume: number | null;
  muted: boolean | null;
}

export interface AudioReport {
  available: boolean;
  defaultSink: string;
  defaultSource: string;
  sinks: AudioEndpoint[];
  sources: AudioEndpoint[];
  error: string | null;
}

const str = (value: unknown): string => (typeof value === "string" ? value : "");
const obj = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

function volumeOf(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.trunc(value) : null;
}

function endpointsOf(value: unknown): AudioEndpoint[] {
  if (!Array.isArray(value)) return [];
  const rows: AudioEndpoint[] = [];
  for (const raw of value) {
    const it = obj(raw);
    if (!it) continue;
    const name = str(it.name);
    if (!name) continue;
    rows.push({
      name,
      volume: volumeOf(it.volume),
      muted: it.muted === true ? true : it.muted === false ? false : null,
    });
  }
  return rows;
}

/** babeld yanıtını ses raporuna çevirir; bozuk satırlar elenir. */
export function normalizeBabeldAudio(payload: unknown): AudioReport {
  const root = obj(payload);
  if (!root) return { available: false, defaultSink: "", defaultSource: "", sinks: [], sources: [], error: "unavailable" };
  const available = root.available === true;
  return {
    available,
    defaultSink: available ? str(root.defaultSink) : "",
    defaultSource: available ? str(root.defaultSource) : "",
    sinks: available ? endpointsOf(root.sinks) : [],
    sources: available ? endpointsOf(root.sources) : [],
    error: available ? null : str(root.error) || "unavailable",
  };
}

export async function fetchBabeldAudio(timeoutMs = 8000): Promise<AudioReport> {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await babeldFetch(`${apiBase()}/runtime/audio`, {
      signal: controller?.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return normalizeBabeldAudio((await res.json()) as unknown);
  } catch (e) {
    return { available: false, defaultSink: "", defaultSource: "", sinks: [], sources: [], error: e instanceof Error ? e.message : String(e) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function postAction(path: string, body: Record<string, unknown>): Promise<{ ok: boolean; error?: string }> {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 10000) : null;
  try {
    const res = await babeldFetch(`${apiBase()}${path}`, {
      method: "POST",
      signal: controller?.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, confirm: true }),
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

/** Çıkış/giriş ses düzeyini ayarlar (0-150, pactl set-*-volume). */
export function setAudioVolume(kind: AudioKind, name: string, volume: number): Promise<{ ok: boolean; error?: string }> {
  return postAction("/runtime/audio/volume", { kind, name, volume: Math.max(0, Math.min(150, Math.trunc(volume))) });
}

/** Çıkış/giriş sessiz durumunu değiştirir (pactl set-*-mute). */
export function setAudioMuted(kind: AudioKind, name: string, muted: boolean): Promise<{ ok: boolean; error?: string }> {
  return postAction("/runtime/audio/mute", { kind, name, muted });
}

/** Varsayılan çıkış/giriş aygıtını seçer (pactl set-default-*). */
export function setDefaultAudio(kind: AudioKind, name: string): Promise<{ ok: boolean; error?: string }> {
  return postAction("/runtime/audio/default", { kind, name });
}
