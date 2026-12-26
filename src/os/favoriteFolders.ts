/* ------------------------------------------------------------------ *
 *  Dosyalar sık kullanılan klasörleri — kenar çubuğu favorileri.
 *
 *  Liste ayarlarda (favoriteFolders) mutlak sanal yollar olarak kalıcı
 *  saklanır; gösterimde yalnız var olan dizinler çözülür (silinen
 *  klasörün kaydı listede kalır, yeniden oluşturulursa geri görünür).
 * ------------------------------------------------------------------ */

import { getNode, normalize } from "./fs";
import type { FSNode } from "./types";

/** Listeyi normalize edip yinelenenleri atar (sıra korunur). */
export function normalizeFavoriteFolders(list: readonly string[] | undefined): string[] {
  const out: string[] = [];
  for (const raw of list ?? []) {
    if (typeof raw !== "string" || !raw) continue;
    const path = normalize(raw);
    if (!out.includes(path)) out.push(path);
  }
  return out;
}

/** Favoriyi ekler ya da çıkarır; mutlak yol normalize edilir. */
export function toggleFavoriteFolder(list: readonly string[] | undefined, path: string): string[] {
  const target = normalize(path);
  const current = normalizeFavoriteFolders(list);
  return current.includes(target) ? current.filter(p => p !== target) : [...current, target];
}

export function isFavoriteFolder(list: readonly string[] | undefined, path: string): boolean {
  return normalizeFavoriteFolders(list).includes(normalize(path));
}

export interface FavoriteFolder {
  path: string;
  name: string;
}

/** Var olan dizinlere çözülmüş favoriler (dosya yolları ve kök dışı kayıplar elenir). */
export function resolveFavoriteFolders(list: readonly string[] | undefined, root: FSNode): FavoriteFolder[] {
  const out: FavoriteFolder[] = [];
  for (const path of normalizeFavoriteFolders(list)) {
    const node = getNode(root, path);
    if (!node || node.type !== "dir") continue;
    out.push({ path, name: path === "/" ? "/" : (path.split("/").pop() ?? path) });
  }
  return out;
}
