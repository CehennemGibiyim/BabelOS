/* ------------------------------------------------------------------ *
 *  Tarayıcı yer işaretleri: kalıcı adres listesi (en yeni üstte).
 *  Ekleme tekilleştirir; var olanı işaretlemek listeden kaldırır.
 * ------------------------------------------------------------------ */

/** Adresi listeye ekler ya da listeden çıkarır; yeni liste döndürür. */
export function toggleBookmark(list: readonly string[] | undefined, url: string): string[] {
  const clean = url.trim();
  const cur = list ?? [];
  if (!clean) return [...cur];
  return cur.includes(clean) ? cur.filter((u) => u !== clean) : [clean, ...cur];
}

export function isBookmarked(list: readonly string[] | undefined, url: string): boolean {
  return (list ?? []).includes(url.trim());
}
