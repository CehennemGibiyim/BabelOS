/** Terminal geçmiş gezintisi — yazılmakta olan taslak (draft) korunur.
 *  `index === -1` canlı giriş satırı demektir (geçmişte gezinilmiyor).
 *  İlk ArrowUp anlık girdiyi taslak olarak saklar; en yeni kayıttan sonraki
 *  ArrowDown bu taslağı geri yükler (eskiden boş satıra düşülüp emek kayboluyordu). */

export interface HistNav {
  index: number;
  draft: string;
}

export const initialHistNav: HistNav = { index: -1, draft: "" };

export function historyUp(
  hist: readonly string[],
  nav: HistNav,
  current: string,
): { nav: HistNav; value: string } {
  if (!hist.length) return { nav, value: current };
  if (nav.index < 0) {
    const index = hist.length - 1;
    return { nav: { index, draft: current }, value: hist[index] };
  }
  const index = Math.min(Math.max(0, nav.index - 1), hist.length - 1);
  return { nav: { ...nav, index }, value: hist[index] };
}

export function historyDown(
  hist: readonly string[],
  nav: HistNav,
  current: string,
): { nav: HistNav; value: string } {
  if (nav.index < 0) return { nav, value: current };
  if (nav.index < hist.length - 1) {
    const index = nav.index + 1;
    return { nav: { ...nav, index }, value: hist[index] };
  }
  return { nav: { index: -1, draft: "" }, value: nav.draft };
}
