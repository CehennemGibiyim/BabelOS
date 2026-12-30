/* ------------------------------------------------------------------ *
 *  Terminal yol tamamlama (Tab): verilen kısmi yolun tamamlanmış
 *  hâlini döndürür. Tek eşleşme tam adı verir (klasörse sonuna "/"
 *  eklenir); birden çok eşleşmede ortak önek, önekten uzunsa o döner.
 *  Gizli girdiler (nokta ile başlayanlar) taban "." ile başlamadıkça
 *  önerilmez. Eşleşme yoksa null.
 * ------------------------------------------------------------------ */

import { getNode, listDir, normalize } from "./fs";
import type { FSNode } from "./types";

function commonPrefix(names: string[]): string {
  let prefix = names[0] ?? "";
  for (const name of names.slice(1)) {
    let i = 0;
    while (i < prefix.length && i < name.length && prefix[i] === name[i]) i++;
    prefix = prefix.slice(0, i);
    if (!prefix) break;
  }
  return prefix;
}

export function completePath(root: FSNode, cwd: string, tail: string): string | null {
  const slash = tail.lastIndexOf("/");
  const dirPart = slash >= 0 ? tail.slice(0, slash + 1) : "";
  const base = slash >= 0 ? tail.slice(slash + 1) : tail;
  const dirPath = normalize(dirPart === "" ? cwd : dirPart.endsWith("/") ? dirPart : `${dirPart}/`, cwd);
  const node = getNode(root, dirPath);
  if (!node || node.type !== "dir") return null;
  const baseLower = base.toLowerCase();
  const matches = listDir(root, dirPath).filter(
    (e) => e.name.toLowerCase().startsWith(baseLower) && (base.startsWith(".") || !e.name.startsWith(".")),
  );
  if (matches.length === 0) return null;
  if (matches.length === 1) {
    const m = matches[0];
    return `${dirPart}${m.name}${m.type === "dir" ? "/" : ""}`;
  }
  const common = commonPrefix(matches.map((m) => m.name));
  return common.length > base.length ? `${dirPart}${common}` : null;
}
