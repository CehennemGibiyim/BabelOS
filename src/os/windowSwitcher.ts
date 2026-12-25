import type { WindowState } from "./types";
import { moveNavIndex } from "./workspaceCards";

/**
 * Alt+Tab hızlı geçiş sırası: son odaklanan pencere en üstte.
 * Odak her zaman en yüksek z'yi aldığından z azalan sıralama
 * yaklaşık bir MRU (en son kullanılan) listesidir.
 */
export function switcherWindowIds(windows: WindowState[]): string[] {
  return [...windows]
    .sort((a, b) => b.z - a.z)
    .map((w) => w.id);
}

/**
 * Alt+Tab açılış seçimi: odaklı pencere listenin başındadır (dizin 0);
 * ilk Tab bir önceki pencereye (yön -1 ile en sonuncuya) gider.
 * İki pencereden azsa geçiş açılmaz (-1 döner).
 */
export function switcherStartIndex(count: number, dir: number): number {
  if (count < 2) return -1;
  return moveNavIndex(0, count, dir);
}
