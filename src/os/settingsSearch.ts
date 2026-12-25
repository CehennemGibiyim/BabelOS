/**
 * Ayarlar araması: panel/alan başlıkları + anahtar sözcükler üzerinde
 * Türkçe dostu (küçük harf + aksan/duyarlılık duyarsız) eşleşme.
 * Boş sorgu liste filtrelerinde "her şeyi göster" demektir; sonuç
 * listesinde ise çağıran boş sorguda hiç sonuç göstermez.
 */
import { normalizeSearchText } from "./workspaceCards";

/** Arama metnini karşılaştırılabilir forma indirger: "Vurgu Rengi" → "vurgu rengi", "Yapay Zekâ" → "yapay zeka", "IŞIK" → "isik". */
export function foldSettingsQuery(s: string): string {
  return normalizeSearchText(s)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/ı/g, "i")
    .trim()
    .replace(/\s+/g, " ");
}

/** Tek metnin sorgudaki her sözcüğü içerip içermediği (boş sorgu her şeyi eşleştirir). */
export function settingsTextMatches(haystack: string, query: string): boolean {
  const needle = foldSettingsQuery(query);
  if (!needle) return true;
  const hay = foldSettingsQuery(haystack);
  return needle.split(" ").every((token) => hay.includes(token));
}

export interface SettingsSearchEntryLike {
  label: string;
  keywords?: string;
}

/** Etiket + anahtar sözcüklerde çok sözcüklü eşleşme; sonuçlar en fazla `limit` tane. */
export function filterSettingsSearch<T extends SettingsSearchEntryLike>(entries: readonly T[], query: string, limit = 8): T[] {
  const needle = foldSettingsQuery(query);
  if (!needle) return [];
  const tokens = needle.split(" ");
  return entries
    .filter((e) => {
      const hay = foldSettingsQuery(`${e.label} ${e.keywords ?? ""}`);
      return tokens.every((token) => hay.includes(token));
    })
    .slice(0, limit);
}
