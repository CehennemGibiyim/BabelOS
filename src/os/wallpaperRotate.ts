/* ------------------------------------------------------------------ *
 *  Duvar kağıdı slayt gösterisi: sıralı kimlik listesinde sonraki
 *  duvar kağıdını döndürür (sonda başa sarar; mevcut kimlik listede
 *  yoksa ilkine geçer). 0 dakika "kapalı" demektir.
 * ------------------------------------------------------------------ */

export const WALLPAPER_ROTATE_MINUTES = [0, 1, 5, 15, 60] as const;

export type WallpaperRotateMinutes = (typeof WALLPAPER_ROTATE_MINUTES)[number];

export function isWallpaperRotateMinutes(value: unknown): value is WallpaperRotateMinutes {
  return typeof value === "number" && (WALLPAPER_ROTATE_MINUTES as readonly number[]).includes(value);
}

/** Sonraki duvar kağıdı kimliği; liste boşsa null. */
export function nextWallpaper(ids: readonly string[], current: string): string | null {
  if (ids.length === 0) return null;
  const i = ids.indexOf(current);
  return i < 0 ? ids[0] : ids[(i + 1) % ids.length];
}
