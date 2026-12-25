/** Son kullanılan uygulamalar listesinde tutulan üst sınır. */
export const MAX_RECENT_APPS = 8;

/**
 * Uygulamayı MRU listesinin başına taşır: yinelenen varsa çıkarılır,
 * liste sınıra kırpılır. Liste zaten başdaysa aynı dizi döner
 * (çağıran taraf değişiklik yoksa kaydetmez).
 */
export function pushRecentApp(list: string[], appId: string): string[] {
  if (!appId) return list;
  if (list[0] === appId) return list;
  return [appId, ...list.filter((id) => id !== appId)].slice(0, MAX_RECENT_APPS);
}
