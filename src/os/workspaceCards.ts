import type { WindowState } from "./types";

/** Genel bakış kartındaki bir pencere dikdörtgeni (yüzde birimi). */
export interface WorkspaceCardRect {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

const clampPct = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * Bir çalışma alanındaki pencereleri kart yüzeyinin yüzdesine çevirir.
 * Ekran dışı/taşan değerler karta kenetlenir; en küçük görünür boyut
 * korunur. Liste z sırasıyla (alttan üste) döner ki kartta son çizilen
 * en üstteki pencere olsun. Ekran boyutu bilinmiyorsa sonuç boştur.
 */
export function workspaceCardRects(
  windows: WindowState[],
  workspace: number,
  viewportWidth: number,
  viewportHeight: number,
): WorkspaceCardRect[] {
  if (!(viewportWidth > 0) || !(viewportHeight > 0)) return [];
  return windows
    .filter((w) => (w.workspace ?? 1) === workspace)
    .sort((a, b) => a.z - b.z)
    .map((w) => {
      if (w.maximized) return { id: w.id, left: 0, top: 0, width: 100, height: 100 };
      const left = clampPct((w.x / viewportWidth) * 100, 0, 97);
      const top = clampPct((w.y / viewportHeight) * 100, 0, 97);
      const width = clampPct((w.w / viewportWidth) * 100, 3, 100 - left);
      const height = clampPct((w.h / viewportHeight) * 100, 3, 100 - top);
      return { id: w.id, left, top, width, height };
    });
}
