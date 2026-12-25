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

const COMBINING_DOT_ABOVE = String.fromCharCode(0x0307);

/**
 * Arama normalleştirmesi: Türkçe küçük harfe çevirir; "İ"nin küçük
 * harf karşılığı "i̇" (i + birleşen nokta) düz "i"ye iner. Böylece
 * "İstanbul" başlığı "istanbul" sorgusuyla da eşleşir.
 */
export function normalizeSearchText(s: string): string {
  return s.toLocaleLowerCase("tr").split(`i${COMBINING_DOT_ABOVE}`).join("i");
}

/** Pencere başlığı arama terimiyle eşleşiyor mu? Boş terim her şeyi eşleştirir. */
export function windowTitleMatches(title: string, query: string): boolean {
  const needle = normalizeSearchText(query).trim();
  if (!needle) return true;
  return normalizeSearchText(title).includes(needle);
}

/** Başlığın vurgulanacak parçası: eşleşme aralığı ya da düz metin. */
export interface TitlePart {
  text: string;
  hit: boolean;
}

/**
 * Başlığı eşleşen/düz parçalara böler (genel bakışta <mark> vurgusu için).
 * Parçaların birleşimi her zaman başlığın kendisidir.
 */
export function highlightTitleParts(title: string, query: string): TitlePart[] {
  const needle = [...normalizeSearchText(query).trim()];
  if (!needle.length) return [{ text: title, hit: false }];
  const chars = [...title];
  const norm = chars.map((c) => normalizeSearchText(c));
  const parts: TitlePart[] = [];
  let i = 0;
  while (i < chars.length) {
    const hit =
      i + needle.length <= chars.length && needle.every((qc, j) => norm[i + j] === qc);
    if (hit) {
      parts.push({ text: chars.slice(i, i + needle.length).join(""), hit: true });
      i += needle.length;
    } else {
      parts.push({ text: chars[i], hit: false });
      i++;
    }
  }
  return parts;
}

/**
 * Boş bir çalışma alanı kaldırılınca daha büyük numaralı alanlardaki
 * pencerelerin yeni numaraları (pencere kimliği + yeni alan).
 */
export function renumberWorkspacesAfterRemoval(
  windows: WindowState[],
  removed: number,
): { id: string; workspace: number }[] {
  const out: { id: string; workspace: number }[] = [];
  for (const w of windows) {
    const ws = w.workspace ?? 1;
    if (ws > removed) out.push({ id: w.id, workspace: ws - 1 });
  }
  return out;
}

/**
 * Kaldırma sonrası etkin alan: kaldırılanın üstündeyse bir azalır;
 * tam kaldırılansa aynı dizine geçer (son kart kaldırıldıysa bir öncekine).
 */
export function activeAfterRemoval(active: number, removed: number, count: number): number {
  if (active > removed) return active - 1;
  if (active === removed) return Math.max(1, Math.min(removed, count - 1));
  return active;
}

/** Klavye kodu (Digit1..4 / Numpad1..4) → masaüstü numarası; değilse null. */
export function workspaceDigitFromCode(code: string): number | null {
  const m = /^(?:Digit|Numpad)([1-4])$/.exec(code);
  return m ? Number(m[1]) : null;
}

/** Çalışma alanının özel adı (varsa, kırpılmış); yoksa null — çağıran varsayılan etiketi kullanır. */
export function workspaceDisplayName(names: string[] | undefined, n: number): string | null {
  const raw = names?.[n - 1];
  const trimmed = typeof raw === "string" ? raw.trim() : "";
  return trimmed ? trimmed : null;
}
