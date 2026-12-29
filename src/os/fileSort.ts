/* ------------------------------------------------------------------ *
 *  Dosyalar sıralama karşılaştırıcısı.
 *
 *  Klasörler her ölçütte önce gelir. Boyut ölçütü dosyada içerik
 *  uzunluğunu (Özellikler'deki gösterimle aynı), klasörde alt ağaç
 *  toplamını kullanır; büyükten küçüğe sıralar, eşitlikte ada döner.
 * ------------------------------------------------------------------ */

import { diskUsage } from "./fs";
import type { FSNode } from "./types";

export type FileSortMode = "nameAsc" | "nameDesc" | "type" | "modified" | "size";

/** Girdinin boyutu: dosya içerik uzunluğu, klasör alt ağaç toplamı. */
export function entrySize(node: FSNode): number {
  return node.type === "file" ? (node.content ?? "").length : diskUsage(node).bytes;
}

/** Dosyalar listesi karşılaştırıcısı (klasörler önce). */
export function compareFileEntries(a: FSNode, b: FSNode, mode: FileSortMode, locale: string): number {
  const folders = Number(b.type === "dir") - Number(a.type === "dir");
  if (folders) return folders;
  const byName = (x: FSNode, y: FSNode) => x.name.localeCompare(y.name, locale, { sensitivity: "base" });
  if (mode === "nameDesc") return -byName(a, b);
  if (mode === "type") {
    const ext = (n: FSNode) => (n.name.includes(".") ? n.name.split(".").pop()! : "");
    return ext(a).localeCompare(ext(b), locale, { sensitivity: "base" }) || byName(a, b);
  }
  if (mode === "modified") return b.modified - a.modified || byName(a, b);
  if (mode === "size") return entrySize(b) - entrySize(a) || byName(a, b);
  return byName(a, b);
}
