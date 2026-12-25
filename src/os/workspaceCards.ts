import type { WindowState } from "./types";

/** Çalışma alanı üst sınırı — Ayarlar'daki seçeneklerle (1–4) uyumlu tutulur. */
export const MAX_WORKSPACES = 4;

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
 * Genel bakışta ok tuşu gezinmesi: hedef listesinde bir sonraki/sıradaki
 * öğenin dizini. Odak listede değilse (current < 0) yöne göre başa ya da
 * sona gidilir; liste sonlarında sarma yapılır. Liste boşsa -1 döner.
 */
export function moveNavIndex(current: number, count: number, dir: number): number {
  if (count <= 0) return -1;
  if (current < 0 || current >= count) return dir < 0 ? count - 1 : 0;
  return (current + dir + count) % count;
}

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
