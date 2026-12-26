/**
 * Başlat "Sabitlenenler" listesi: varsayılan liste + kullanıcının
 * sağ tıklayarak sabitledikleri/kaldırdıkları (settings.startPinnedApps,
 * custom uygulamalar "custom:" önekiyle). Dock'un kendi sabit listesi
 * bundan bağımsızdır (Windows 11'deki gibi).
 */
export const DEFAULT_START_PINNED: readonly string[] = [
  "assistant", "files", "browser", "store", "extensions",
  "terminal", "code", "forge", "writer", "image",
];

/**
 * Kaydedilmiş listeyi geçerli uygulamalarla çözer: tanımsızsa varsayılan,
 * her durumda bilinmeyen kimlikler elenir ve tekiller korunur.
 */
export function resolveStartPinned(list: readonly string[] | undefined, knownIds: Iterable<string>): string[] {
  const known = new Set(knownIds);
  const source = list ?? DEFAULT_START_PINNED;
  const out: string[] = [];
  for (const id of source) {
    if (known.has(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

/** Listede varsa kaldırır, yoksa sona ekler; yeni dizi döner. */
export function toggleStartPin(list: readonly string[], appId: string): string[] {
  return list.includes(appId) ? list.filter((id) => id !== appId) : [...list, appId];
}

/** Babel barı sabitleri aynı çözümleme/geçiş mantığını kullanır; varsaydığı varsayılan liste ortaktır. */
export const DEFAULT_DOCK_PINNED: readonly string[] = DEFAULT_START_PINNED;
export const resolvePinnedApps = resolveStartPinned;
export const togglePinnedApp = toggleStartPin;

/** Öğeyi hedef öğenin önüne taşır (bar sıralaması); bilinmeyen kimliklerde liste aynı döner. */
export function movePinnedApp(list: readonly string[], fromId: string, toId: string): string[] {
  if (fromId === toId) return [...list];
  const from = list.indexOf(fromId);
  if (from < 0 || !list.includes(toId)) return [...list];
  const out = list.filter((id) => id !== fromId);
  out.splice(out.indexOf(toId), 0, fromId);
  return out;
}
