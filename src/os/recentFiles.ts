/* ------------------------------------------------------------------ *
 *  Uygulama başına son kullanılan öğeler (dock atlama listeleri için).
 *
 *  Harita ayarlarda (recentFiles) saklanır: anahtar uygulama kimliği,
 *  değer MRU (en yeni başta) yol/adres listesi. Dosya sistemi yolları
 *  normalize edilir; URL'ler kırpılır. Liste zaten başdaysa aynı
 *  nesne döner (çağıran taraf değişiklik yoksa ayarı yazmaz).
 * ------------------------------------------------------------------ */

import { normalize } from "./fs";

/** Uygulama başına tutulan son öğe üst sınırı. */
export const MAX_RECENT_FILES_PER_APP = 5;

export type RecentFilesMap = Record<string, string[]>;

/** Öğeyi normalize eder: "/" ile başlayanlar sanal yol olarak çözülür. */
function normalizeRecentItem(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  return trimmed.startsWith("/") ? normalize(trimmed) : trimmed;
}

/** Uygulamanın son öğe listesini döner (bozuk kayıtlar elenir). */
export function recentFilesFor(map: RecentFilesMap | undefined, appId: string): string[] {
  const list = map?.[appId];
  if (!Array.isArray(list)) return [];
  return list.filter((v): v is string => typeof v === "string" && v.length > 0);
}

/**
 * Öğeyi MRU başına taşır (yinelenen çıkarılır, sınır uygulanır).
 * Değişiklik yoksa aynı harita nesnesi döner.
 */
export function pushRecentFile(
  map: RecentFilesMap | undefined,
  appId: string,
  raw: string,
): RecentFilesMap {
  const current: RecentFilesMap = map ?? {};
  const item = typeof raw === "string" ? normalizeRecentItem(raw) : "";
  if (!item || !appId) return current;
  const list = recentFilesFor(current, appId);
  if (list[0] === item) return current;
  const next = [item, ...list.filter(v => v !== item)].slice(0, MAX_RECENT_FILES_PER_APP);
  return { ...current, [appId]: next };
}
