/* ------------------------------------------------------------------ *
 *  Pencere tutturma düzenleri — saf geometri.
 * snapArea: masaüstü çalışma alanı (üst çubuk + dock aralığı).
 * Kenarlar tam sayı bölünür; parçalar arasında boşluk/taşma olmaz.
 * ------------------------------------------------------------------ */

export interface SnapRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type SnapLayout =
  | "left"
  | "right"
  | "left-third"
  | "center-third"
  | "right-third"
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right";

export const SNAP_LAYOUTS: SnapLayout[] = [
  "left",
  "right",
  "left-third",
  "center-third",
  "right-third",
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
];

const halves = (start: number, size: number): [number, number, number] => {
  const mid = start + Math.floor(size / 2);
  return [start, mid, start + size];
};

const thirds = (start: number, size: number): [number, number, number, number] => {
  const a = start + Math.floor(size / 3);
  const b = start + Math.floor((2 * size) / 3);
  return [start, a, b, start + size];
};

/** Düzenin çalışma alanındaki dikdörtgeni. */
export function layoutRect(layout: SnapLayout, area: SnapRect): SnapRect {
  const [x0, xm, x1] = halves(area.x, area.w);
  const [tx0, tx1, tx2, tx3] = thirds(area.x, area.w);
  const [y0, ym, y1] = halves(area.y, area.h);
  switch (layout) {
    case "left":
      return { x: x0, y: area.y, w: xm - x0, h: area.h };
    case "right":
      return { x: xm, y: area.y, w: x1 - xm, h: area.h };
    case "left-third":
      return { x: tx0, y: area.y, w: tx1 - tx0, h: area.h };
    case "center-third":
      return { x: tx1, y: area.y, w: tx2 - tx1, h: area.h };
    case "right-third":
      return { x: tx2, y: area.y, w: tx3 - tx2, h: area.h };
    case "top-left":
      return { x: x0, y: y0, w: xm - x0, h: ym - y0 };
    case "top-right":
      return { x: xm, y: y0, w: x1 - xm, h: ym - y0 };
    case "bottom-left":
      return { x: x0, y: ym, w: xm - x0, h: y1 - ym };
    case "bottom-right":
      return { x: xm, y: ym, w: x1 - xm, h: y1 - ym };
  }
}

/**
 * Düzen sonrası kalan tek dikdörtgen alan (Snap Assist hedefi).
 * Yarım ve uç üçte bir düzenlerinde tamamlayıcı tek dikdörtgendir;
 * orta üçte bir ve çeyreklerde tamamlayıcı L biçimli olduğundan null döner.
 */
export function remainingRect(layout: SnapLayout, area: SnapRect): SnapRect | null {
  const [x0, xm, x1] = halves(area.x, area.w);
  const [, tx1, tx2] = thirds(area.x, area.w);
  switch (layout) {
    case "left":
      return { x: xm, y: area.y, w: x1 - xm, h: area.h };
    case "right":
      return { x: x0, y: area.y, w: xm - x0, h: area.h };
    case "left-third":
      return { x: tx1, y: area.y, w: x1 - tx1, h: area.h };
    case "right-third":
      return { x: x0, y: area.y, w: tx2 - x0, h: area.h };
    default:
      return null;
  }
}
