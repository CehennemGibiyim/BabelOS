/* ------------------------------------------------------------------ *
 *  BabelOS · Eklenti mağazası
 *  - Katalog tek bir JSON dosyasıdır: `babelos.catalog` + `extensions[]`
 *  - Her eklenti kaydı, eklentinin TAM manifestini taşır ve o manifesti
 *    imzalar. Yani mağaza "öneri"dir; kurulum yine imza + güven + iptal
 *    kontrolünden geçer (mağazaya güvenmek zorunda değilsin).
 *  - Katalog dosyası da imzalanabilir; imza geçersizse içerik gösterilmez.
 * ------------------------------------------------------------------ */

import { parseExtension, validateExtension, type ExtensionManifest } from "./extensionPackage";
import { verifyDocument, type Verification } from "./signing";

export const CATALOG_FORMAT = "babelos.catalog";
export const CATALOG_VERSION = 1;
export const MAX_CATALOG_BYTES = 1024 * 1024;

export interface CatalogEntry {
  /** Mağaza kaydı kimliği (manifest kimliğinden bağımsız olabilir). */
  id: string;
  /** Kataloğun iddia ettiği kategori/etiketler. */
  tags?: string[];
  /** Tam eklenti manifesti (imzalı olabilir). */
  manifest: ExtensionManifest;
  /** Mağazanın kısa tanıtımı. */
  blurb?: string;
}

export interface Catalog {
  format: typeof CATALOG_FORMAT;
  version: number;
  name: string;
  publisher?: string;
  updatedAt?: string;
  entries: CatalogEntry[];
}

export type CatalogErrorCode = "format" | "version" | "fields" | "size" | "json" | "entries";

export type CatalogResult =
  | { ok: true; catalog: Catalog }
  | { ok: false; error: { code: CatalogErrorCode; message: string } };

const ID_RE = /^[a-z0-9][a-z0-9._-]{1,63}$/;

function fail(code: CatalogErrorCode, message: string): CatalogResult {
  return { ok: false, error: { code, message } };
}

export function validateCatalog(value: unknown): CatalogResult {
  if (!value || typeof value !== "object" || Array.isArray(value)) return fail("json", "Katalog bir JSON nesnesi olmalı.");
  const raw = value as Record<string, unknown>;
  if (raw.format !== CATALOG_FORMAT) return fail("format", `Bu dosya BabelOS eklenti kataloğu değil (format: ${String(raw.format ?? "yok")}).`);
  if (raw.version !== CATALOG_VERSION) return fail("version", `Desteklenmeyen katalog sürümü: ${String(raw.version)}.`);
  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  if (!name || name.length > 64) return fail("fields", "Katalog adı 1–64 karakter olmalı.");
  if (!Array.isArray(raw.entries) || raw.entries.length === 0) return fail("entries", "Katalog en az bir eklenti içermeli.");
  if (raw.entries.length > 50) return fail("entries", "Bir katalogda en fazla 50 eklenti olabilir.");

  const seen = new Set<string>();
  const entries: CatalogEntry[] = [];
  for (const [index, item] of (raw.entries as unknown[]).entries()) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return fail("entries", `${index + 1}. kayıt bir nesne değil.`);
    const entry = item as Record<string, unknown>;
    const id = typeof entry.id === "string" ? entry.id.trim() : "";
    if (!ID_RE.test(id)) return fail("entries", `${index + 1}. kayıt kimliği geçersiz.`);
    if (seen.has(id)) return fail("entries", `Yinelenen kayıt kimliği: ${id}`);
    seen.add(id);
    const manifest = validateExtension(entry.manifest);
    // Never echo entry-supplied names into errors: a rejected catalog must not surface its content.
    if (!manifest.ok || !manifest.extension) return fail("entries", `${index + 1}. kayıt geçersiz: ${manifest.error?.code ?? "fields"} (${manifest.error?.message ?? "eklenti doğrulanamadı"})`);
    const tags = Array.isArray(entry.tags)
      ? entry.tags.filter((tag): tag is string => typeof tag === "string").map((tag) => tag.slice(0, 24)).slice(0, 6)
      : [];
    entries.push({
      id,
      tags,
      manifest: manifest.extension,
      blurb: typeof entry.blurb === "string" ? entry.blurb.slice(0, 200) : undefined,
    });
  }
  return { ok: true, catalog: {
    format: CATALOG_FORMAT,
    version: CATALOG_VERSION,
    name,
    publisher: typeof raw.publisher === "string" ? raw.publisher.slice(0, 64) : undefined,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt.slice(0, 32) : undefined,
    entries,
  } };
}

export function parseCatalog(text: string): CatalogResult {
  if (text.length > MAX_CATALOG_BYTES) return fail("size", "Katalog 1 MB sınırını aşıyor.");
  let value: unknown;
  try { value = JSON.parse(text); } catch { return fail("json", "Katalog geçerli JSON değil."); }
  return validateCatalog(value);
}

export function serializeCatalog(catalog: Catalog): string {
  return JSON.stringify(catalog, null, 2);
}

/**
 * Katalog imzasını doğrular.
 *
 * ÖNEMLİ: Katalog ancak ÜST DÜZEYDE bir `signature` alanı taşıyorsa imzalıdır.
 * Bir kaydın manifesti kendi `signature` bloğunu taşır; bu, kataloğu imzalamaz.
 * Ham JSON doğrulanır ve imza geçersizse katalog içeriği gösterilmez.
 */
export async function verifyCatalog(
  text: string,
  trustedKeys: Set<string>,
  revokedKeys: Set<string>,
): Promise<Verification> {
  try {
    const raw: unknown = JSON.parse(text);
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { status: "invalid", reason: "Katalog nesnesi geçersiz." };
    const document = raw as Record<string, unknown>;
    if (document.signature === undefined) return { status: "unsigned" };
    return await verifyDocument(document, trustedKeys, revokedKeys);
  } catch {
    return { status: "invalid", reason: "Katalog okunamadı." };
  }
}

/** Katalogdan gelen kaydı kurulum için metne çevirir (imza bloğu aynen korunur). */
export function entryToManifestJson(entry: CatalogEntry): string {
  return JSON.stringify(entry.manifest);
}

/** Kurulum öncesi kaydın kendi imzasını doğrular (katalog imzasından bağımsız). */
export async function verifyEntry(
  entry: CatalogEntry,
  trustedKeys: Set<string>,
  revokedKeys: Set<string>,
): Promise<Verification> {
  return verifyDocument(entry.manifest as unknown as Record<string, unknown>, trustedKeys, revokedKeys);
}

/** Güven/iptal listelerinden doğrulama kümelerini üretir. */
export function trustSets(trusted: { keyId: string }[], revoked: { keyId: string }[]) {
  return { trustedKeys: new Set(trusted.map((k) => k.keyId)), revokedKeys: new Set(revoked.map((k) => k.keyId)) };
}

/** Katalogdaki manifestin imza durumunu insan diline çevirir. */
export function entryStatusLabel(verification: Verification): string {
  switch (verification.status) {
    case "trusted": return `🔏 güvenilir yayıncı (${verification.signer ?? "?"})`;
    case "valid": return `🔏 imzalı (${verification.signer ?? "?"}) — güvenilmiyor`;
    case "revoked": return "🚫 iptal edilmiş anahtar";
    case "invalid": return "⚠ imza geçersiz";
    default: return "imzasız";
  }
}

export { parseExtension };
