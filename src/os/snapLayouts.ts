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

/* ------------------------------------------------------------------ *
 *  Tutturma grupları — saklı durum yerine geometri çıkarımı.
 *
 *  Bir pencere, dikdörtgeni güncel çalışma alanı için bir düzen
 *  dikdörtgenine denk düşüyorsa "tutturulmuş" sayılır (6px tolerans;
 *  kenar-sürükleme ve Meta+Ok yolları aynı geometriyi birkaç piksel
 *  farkla üretir). Sürüklenen pencerenin grubu, aynı çalışma
 * alanındaki tutturulmuş ve çakışmayan pencerelerden oluşur;
 * grup sürükleme başlangıcında çözülür, ayrıca kayıt tutulmaz.
 * Tolerans 10px: Meta+Ok sağ yarısı düzen dikdörtgeninden 8px kayık
 * üretilir; komşu düzenler en az yarı ekran uzakta olduğundan
 * karışma riski yoktur.
 * ------------------------------------------------------------------ */

export interface SnapWindowLike {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  z?: number;
  maximized?: boolean;
  workspace?: number;
}

const RECT_TOLERANCE = 10;

function rectEquals(a: SnapRect, b: SnapRect): boolean {
  return (
    Math.abs(a.x - b.x) <= RECT_TOLERANCE &&
    Math.abs(a.y - b.y) <= RECT_TOLERANCE &&
    Math.abs(a.w - b.w) <= RECT_TOLERANCE &&
    Math.abs(a.h - b.h) <= RECT_TOLERANCE
  );
}

/** Dikdörtgen hangi tutturma düzenine denk düşüyor (varsa)? */
export function snappedLayoutOf(rect: SnapRect, area: SnapRect): SnapLayout | null {
  for (const layout of SNAP_LAYOUTS) {
    if (rectEquals(rect, layoutRect(layout, area))) return layout;
  }
  return null;
}

function rectsOverlap(a: SnapRect, b: SnapRect): boolean {
  const iw = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const ih = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return iw > 4 && ih > 4;
}

/**
 * Sürüklenen pencerenin tutturma grubu üyeleri (sürüklenen dahil).
 * Sürüklenen tutturulmadıysa ya da büyütülmüşse grup yalnız kendisidir.
 * Üst üste binen aynı yuva adaylarında öndeki (büyük z) kazanır.
 */
export function snapGroupMembers(windows: SnapWindowLike[], draggedId: string, area: SnapRect): string[] {
  const rectOf = (w: SnapWindowLike): SnapRect => ({ x: w.x, y: w.y, w: w.w, h: w.h });
  const dragged = windows.find((w) => w.id === draggedId);
  if (!dragged || dragged.maximized || !snappedLayoutOf(rectOf(dragged), area)) return [draggedId];
  const ws = dragged.workspace ?? 1;
  const accepted: SnapWindowLike[] = [dragged];
  const candidates = windows
    .filter((w) => w.id !== draggedId && (w.workspace ?? 1) === ws && !w.maximized && snappedLayoutOf(rectOf(w), area))
    .sort((a, b) => (b.z ?? 0) - (a.z ?? 0));
  for (const cand of candidates) {
    if (accepted.every((w) => !rectsOverlap(rectOf(w), rectOf(cand)))) accepted.push(cand);
  }
  return accepted.map((w) => w.id);
}
