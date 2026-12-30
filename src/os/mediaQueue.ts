/** Medya kuyruğu gezinmesi — dairesel (sondan başa döner).
 *  Boş kuyrukta null; tek öğeli kuyrukta aynı öğe.
 *  Geçerli öğe kuyrukta yoksa (hiç seçilmedi / kaldırıldı):
 *  ileri → ilk öğe, geri → son öğe. */
export function queueStep(
  queue: readonly string[],
  current: string | null,
  dir: 1 | -1,
): string | null {
  if (!queue.length) return null;
  const idx = current ? queue.indexOf(current) : -1;
  if (idx < 0) return dir === 1 ? queue[0] : queue[queue.length - 1];
  return queue[(idx + dir + queue.length) % queue.length];
}
