/* ------------------------------------------------------------------ *
 *  Masaüstünü göster (Super+D) saf mantığı.
 *
 *  Gizleme: etkin masaüstündeki, zaten küçültülmemiş pencereler.
 *  Geri getirme: gizleme anında kaydedilip hâlâ küçültülmüş olanlar
 *  (sonradan açılanlar ve elle geri getirilenler dokunulmadan kalır;
 *  kapatılan pencereler sessizce düşer).
 * ------------------------------------------------------------------ */

export interface DesktopWindowLike {
  id: string;
  workspace?: number;
  minimized?: boolean;
}

/** Masaüstünü gösterirken küçültülecek pencere kimlikleri. */
export function hideableWindowIds(windows: readonly DesktopWindowLike[], activeWorkspace: number): string[] {
  return windows
    .filter((w) => (w.workspace ?? 1) === activeWorkspace && !w.minimized)
    .map((w) => w.id);
}

/** Geri getirme anında gerçekten geri açılacak kimlikler (kayıtlı ∩ küçültülmüş ∩ var). */
export function restorableWindowIds(windows: readonly DesktopWindowLike[], savedIds: readonly string[]): string[] {
  const saved = new Set(savedIds);
  return windows.filter((w) => saved.has(w.id) && w.minimized).map((w) => w.id);
}
