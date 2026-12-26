/* ------------------------------------------------------------------ *
 *  Başlat menüsü arama indeksi — uygulamalar + sanal disk dosyaları +
 *  Denetim Masası sekmeleri tek sorguda, kind bazında sınırlı sonuçlarla.
 *  Saf/sıralı skorlama: başlık öneki > kelime başı > alt dize > ipucu.
 * ------------------------------------------------------------------ */

import { parentOf } from "./fs";
import type { FSNode } from "./types";

export type SearchKind = "app" | "file" | "setting";

export interface SearchEntry {
  kind: SearchKind;
  /** app: uygulama kimliği · file: yol · setting: Denetim Masası sekmesi */
  id: string;
  title: string;
  /** İkincil satır (dosya üst dizini, sekme adı veya uygulama açıklaması). */
  hint: string;
  /** Yalnız dosyalarda: dizin mi? */
  isDir?: boolean;
  /** Yalnız dosyalarda: babeld üzerinden gerçek ana bilgisayar dosyası mı?
   *  id bu durumda `HOST_ENTRY_PREFIX + mutlak yol` biçimindedir. */
  host?: boolean;
}

/** Host dosya girdisi id öneki — sanal yol kimlikleriyle çakışmayı önler. */
export const HOST_ENTRY_PREFIX = "host:";

export const SEARCH_KIND_ORDER: SearchKind[] = ["app", "file", "setting"];

/** Türkçe duyarklı küçük harf (I→ı, İ→i). */
const norm = (s: string): string => s.toLocaleLowerCase("tr");

function tokenScore(token: string, title: string, hint: string): number {
  if (title.startsWith(token)) return 100;
  const wordIdx = title.search(new RegExp(`(^|[\\s._/-])${escapeRegExp(token)}`));
  if (wordIdx >= 0) return 60;
  if (title.includes(token)) return 40;
  if (hint.includes(token)) return 10;
  return 0;
}

const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Sorgudaki her belirteç başlık+ipucunda geçmeli; skorlar toplanır. */
export function scoreEntry(query: string, entry: SearchEntry): number {
  const tokens = norm(query).split(/\s+/).filter(Boolean);
  if (!tokens.length) return 0;
  const title = norm(entry.title);
  const hint = norm(entry.hint);
  let total = 0;
  for (const token of tokens) {
    const score = tokenScore(token, title, hint);
    if (score === 0) return 0;
    total += score;
  }
  return total;
}

/** Girdi listesini sorguya göre kind gruplarıyla döner; her grup kendi sınırına kesilir. */
export function searchEntries(
  entries: SearchEntry[],
  query: string,
  limits: Record<SearchKind, number> = { app: 6, file: 6, setting: 5 },
): Record<SearchKind, SearchEntry[]> {
  const grouped: Record<SearchKind, SearchEntry[]> = { app: [], file: [], setting: [] };
  if (!norm(query).trim()) return grouped;
  const scored = entries
    .map((entry) => ({ entry, score: scoreEntry(query, entry) }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title, "tr"));
  for (const { entry } of scored) {
    if (grouped[entry.kind].length < limits[entry.kind]) grouped[entry.kind].push(entry);
  }
  return grouped;
}

/** Sanal diski türte (en fazla `max` girdi, derinlik 8) — kök dizin kendisi hariç. */
export function buildFileEntries(root: FSNode, max = 400): SearchEntry[] {
  const out: SearchEntry[] = [];
  const walk = (node: FSNode, path: string, depth: number) => {
    if (out.length >= max || depth > 8) return;
    for (const child of Object.values(node.children ?? {})) {
      if (out.length >= max) return;
      const childPath = path === "/" ? `/${child.name}` : `${path}/${child.name}`;
      out.push({
        kind: "file",
        id: childPath,
        title: child.name,
        hint: parentOf(childPath),
        isDir: child.type === "dir",
      });
      if (child.type === "dir") walk(child, childPath, depth + 1);
    }
  };
  walk(root, "/", 0);
  return out;
}

/** Dosya girdisinden açılacak dizin (dosyanın kendisi yerine üst dizini). */
export function fileOpenPath(entry: SearchEntry): string {
  return entry.isDir ? entry.id : parentOf(entry.id);
}

/** Host girdisinden Dosyalar'da açılacak mutlak dizin (dosyada üst dizin). */
export function hostOpenDir(entry: SearchEntry): string {
  const abs = entry.id.startsWith(HOST_ENTRY_PREFIX) ? entry.id.slice(HOST_ENTRY_PREFIX.length) : entry.id;
  if (entry.isDir) return abs;
  const slash = abs.lastIndexOf("/");
  return slash > 0 ? abs.slice(0, slash) : "/";
}
