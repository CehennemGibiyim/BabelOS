/* ------------------------------------------------------------------ *
 *  Ana bilgisayar dosya araması — babeld GET /runtime/files/search
 *  (Başlat menüsü + spotlight).
 *
 *  Sonuçlar babeld'in ev dizini altında sınırlı taramasından gelir;
 *  web demosunda babeld yoktur, dürüstçe boş liste döner (uydurma
 *  host sonucu üretilmez). İstek belirteç kapılıdır; ağ hatası ve
 *  zaman aşımı sessizce [] olur — arama sanal sonuçları etkilemez.
 * ------------------------------------------------------------------ */

import { apiBase, babeldFetch } from "./babeld";
import { HOST_ENTRY_PREFIX, type SearchEntry } from "./searchIndex";

export interface HostFileHit {
  name: string;
  /** Mutlak ana bilgisayar yolu. */
  path: string;
  /** Ev dizinine göreli yol (ipucu gösterimi için). */
  relative: string;
  isDir: boolean;
  size: number | null;
}

const str = (value: unknown): string => (typeof value === "string" ? value : "");

/** babeld yanıtını HostFileHit[]'e çevirir; bozuk satırlar elenir. */
export function normalizeHostSearch(payload: unknown): HostFileHit[] {
  if (!payload || typeof payload !== "object") return [];
  const rows = (payload as Record<string, unknown>).items;
  if (!Array.isArray(rows)) return [];
  const out: HostFileHit[] = [];
  for (const raw of rows) {
    if (!raw || typeof raw !== "object") continue;
    const it = raw as Record<string, unknown>;
    const name = str(it.name);
    const path = str(it.path);
    if (!name || !path.startsWith("/")) continue;
    const isDir = it.isDir === true || it.type === "dir";
    const size = typeof it.size === "number" && Number.isFinite(it.size) ? Math.max(0, Math.round(it.size)) : null;
    out.push({ name, path, relative: str(it.relative) || name, isDir, size: isDir ? null : size });
  }
  return out;
}

/** Hit'leri arama indeksine çevirir: id host öneki taşır, ipucu göreli üst dizindir. */
export function hostSearchEntries(hits: HostFileHit[]): SearchEntry[] {
  return hits.map(hit => {
    const slash = hit.relative.lastIndexOf("/");
    return {
      kind: "file" as const,
      id: `${HOST_ENTRY_PREFIX}${hit.path}`,
      title: hit.name,
      hint: slash >= 0 ? hit.relative.slice(0, slash) : "~",
      isDir: hit.isDir,
      host: true,
    };
  });
}

/** En az 2 karakterlik sorguda babeld'i yoklar; her başarısızlıkta []. */
export async function searchHostFiles(query: string, signal?: AbortSignal, timeoutMs = 5000): Promise<HostFileHit[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  signal?.addEventListener("abort", onAbort, { once: true });
  if (signal?.aborted) { signal.removeEventListener("abort", onAbort); return []; }
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await babeldFetch(`${apiBase()}/runtime/files/search?q=${encodeURIComponent(q)}`, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return [];
    return normalizeHostSearch(await res.json().catch(() => null));
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}
