/* ------------------------------------------------------------------ *
 *  Masaüstü simge çoklu seçimi — saf geometri yardımcıları.
 *
 *  Rubber-band (sürükleyerek seçim) dikdörtgeni masaüstü kökünde
 *  izlenir; kesişen simgelerin kimlikleri seçim kümesini kurar.
 *  Ctrl/Cmd+tık aynı kümeyi simge bazında değiştirir. Uygulamalar
 *  sıradan tıklama ile açılmaya devam eder; seçim yalnız görseldir
 *  ve toplu kaldırmada (ek simgeler) kullanılır.
 * ------------------------------------------------------------------ */

export interface RectLike {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RubberRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** İki nokta arasındaki seçim dikdörtgeni (yön bağımsız). */
export function rubberRect(ax: number, ay: number, bx: number, by: number): RubberRect {
  return {
    left: Math.min(ax, bx),
    top: Math.min(ay, by),
    right: Math.max(ax, bx),
    bottom: Math.max(ay, by),
  };
}

/** Simge dikdörtgeni seçim alanıyla kesişiyor mu? (kenara değme sayılmaz) */
export function rectIntersectsRubber(rect: RectLike, rubber: RubberRect): boolean {
  return (
    rect.x < rubber.right &&
    rect.x + rect.w > rubber.left &&
    rect.y < rubber.bottom &&
    rect.y + rect.h > rubber.top
  );
}

/** Dikdörtgen içindeki simge kimlikleri (verilenrect'leriyle). */
export function idsInRubber(
  items: { id: string; rect: RectLike }[],
  rubber: RubberRect,
): string[] {
  return items.filter((it) => rectIntersectsRubber(it.rect, rubber)).map((it) => it.id);
}

/** Ctrl/Cmd+tık: kimliği kümede değiştirir; yeni küme döner. */
export function toggleInSet(set: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(set);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

/* ------------------------------------------------------------------ *
 *  Klavye gezinmesi — ok tuşlarıyla simgeden simgeye odak taşıma.
 *  Düzen (otomatik/elle) fark etmez: komşuluk merkez noktalarından
 *  geometrik olarak bulunur.
 * ------------------------------------------------------------------ */

export type IconDirection = "up" | "down" | "left" | "right";

const DIR_VECTORS: Record<IconDirection, { x: number; y: number }> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

/**
 * Verilen yönden en yakın komşu simgeyi döner. Adaylar ana eksende
 * ileride olmalı; skor ana eksen mesafesi + yan sapmanın 3 katıdır
 * (aynı satır/sütundaki komşu çaprazdakine üstün gelir). Yoksa null.
 */
export function nearestIconInDirection(
  items: { id: string; cx: number; cy: number }[],
  currentId: string,
  direction: IconDirection,
): string | null {
  const cur = items.find((it) => it.id === currentId);
  if (!cur) return null;
  const v = DIR_VECTORS[direction];
  let best: string | null = null;
  let bestScore = Infinity;
  for (const it of items) {
    if (it.id === currentId) continue;
    const dx = it.cx - cur.cx;
    const dy = it.cy - cur.cy;
    const along = dx * v.x + dy * v.y;
    if (along <= 4) continue;
    const across = Math.abs(direction === "up" || direction === "down" ? dx : dy);
    const score = along + across * 3;
    if (score < bestScore) {
      bestScore = score;
      best = it.id;
    }
  }
  return best;
}
