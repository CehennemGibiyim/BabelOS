/* ------------------------------------------------------------------ *
 *  BabelOS · Tarayıcı eklentisi paketi (.bext)
 *  "İndir → kur → aç/kapat → kaldır" akışı; WebStore'a benzer.
 *
 *  İKİ KURULUM MODU:
 *  - "rules"  : Bildirimsel içerik kuralı (harici listeler). Deterministik,
 *               ağ erişimi yok, her tarayıcıda web demosunda çalışır.
 *               Chromium DNR kural dilinin alt kümesi desteklenir.
 *  - "script" : Kullanıcı betiği (Greasemonkey/Tampermonkey tarzı). Siteye
 *               kod enjekte eder; yalnızca AÇIK izin + yerel masaüstü
 *               kabuğunda çalışır. Web demosunda çalıştırılmaz.
 * ------------------------------------------------------------------ */

import type { SignatureBlock } from "./signing";

export const EXTENSION_FORMAT = "babelos.extension";
export const EXTENSION_VERSION = 1;
export const MAX_EXTENSION_BYTES = 128 * 1024;

export type ExtensionKind = "rules" | "script";

export interface UrlFilter {
  /** "domain", "host" veya "contains" */
  type: "domain" | "host" | "contains";
  value: string;
}

export interface ContentRule {
  /** Kural kimliği (paket içinde benzersiz olmalı). */
  id: string;
  /** Görünür insan açıklaması. */
  label: string;
  /** Eşleşen adresler. */
  urls: UrlFilter[];
  /** Eşleşen sekmede çalışacak CSS (yalnızca "rules" modunda). */
  css?: string;
  /** Sayfada gizlenecek CSS seçicileri. */
  hide?: string[];
  enabled?: boolean;
}

export interface ExtensionManifest {
  format: typeof EXTENSION_FORMAT;
  version: number;
  id: string;
  name: string;
  icon: string;
  desc: string;
  kind: ExtensionKind;
  /** Yalnızca "script" modunda: çalıştırılacak kullanıcı betiği. */
  script?: string;
  /** "script" için adres kalıpları. */
  matches?: string[];
  rules?: ContentRule[];
  /** Kullanıcı betiği için açık onay metni (kind=script ise zorunlu). */
  permissionNote?: string;
  provider?: string;
  createdAt?: number;
  /**
   * Paketin kendi yayın sürümü (X.Y.Z) — `version` alanı biçim sürümüdür,
   * bu alan yayıncının yayınladığı sürümdür. İsteğe bağlıdır; yoksa
   * `packageVersionOf` ile `1.0.0` sayılır. İmzalı içeriğin parçasıdır.
   */
  packageVersion?: string;
  /** İsteğe bağlı yayıncı imzası (bkz. signing.ts). Doğrulama packages.ts ile aynı. */
  signature?: SignatureBlock;
}

export type ExtensionErrorCode = "format" | "version" | "fields" | "size" | "json" | "permission" | "rules";

export interface ExtensionResult {
  ok: boolean;
  extension?: ExtensionManifest;
  error?: { code: ExtensionErrorCode; message: string };
}

const ID_RE = /^[a-z0-9][a-z0-9._-]{1,63}$/;
const EXT_NAME_MAX = 48;
const EXT_DESC_MAX = 160;
const SCRIPT_MAX = 64 * 1024;
const CSS_MAX = 32 * 1024;
/** 1–3 sayısal bölüm, her bölüm 1–4 hane: "1", "2.3", "1.2.3" gibi. */
const PACKAGE_VERSION_RE = /^\d{1,4}(?:\.\d{1,4}){0,2}$/;

/** Alan yoksa varsayılan yayın sürümü (karşılaştırma ve mağaza için). */
export const DEFAULT_PACKAGE_VERSION = "1.0.0";

/** Manifestin yayın sürümünü döner; alan yoksa `1.0.0`. */
export function packageVersionOf(manifest: { packageVersion?: string }): string {
  return manifest.packageVersion ?? DEFAULT_PACKAGE_VERSION;
}

function versionSegments(value: string): [number, number, number] {
  const parts = value.split(".").map((part) => Number.parseInt(part, 10));
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

/** Sayısal sürüm karşılaştırması: -1 (a küçük), 0 (eşit), 1 (a büyük). "1.10" > "1.9". */
export function comparePackageVersions(a: string, b: string): number {
  const left = versionSegments(a);
  const right = versionSegments(b);
  for (let index = 0; index < 3; index += 1) {
    if (left[index] !== right[index]) return left[index] < right[index] ? -1 : 1;
  }
  return 0;
}

/** `candidate`, `current`'ten yeni mi? (Yükseltme önerisi yalnızca bununla verilir.) */
export function isNewerPackageVersion(candidate: string, current: string): boolean {
  return comparePackageVersions(candidate, current) > 0;
}

/**
 * Güncelleme sırasında kullanıcı durumunu korur: aynı kimlikli kuralların
 * açıkça seçilmiş etkinlik tercihi yeni manifesti ezer; yeni kurallar
 * yayıncının varsayılanını taşır.
 */
export function mergeRuleEnableStates(
  previous: ContentRule[] | undefined,
  next: ContentRule[],
): ContentRule[] {
  if (!previous || previous.length === 0) return next;
  const choices = new Map(previous.filter((rule) => rule.enabled !== undefined).map((rule) => [rule.id, rule.enabled]));
  if (choices.size === 0) return next;
  return next.map((rule) => {
    const chosen = choices.get(rule.id);
    return chosen === undefined ? rule : { ...rule, enabled: chosen };
  });
}

function fail(code: ExtensionErrorCode, message: string): ExtensionResult {
  return { ok: false, error: { code, message } };
}

export function extensionIdFrom(name: string): string {
  const slug = name
    .toLocaleLowerCase("tr")
    .replace(/[çğıöşü]/g, (c) => ({ ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" }[c] ?? c))
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return slug.length >= 2 ? slug : `ext-${Date.now().toString(36)}`;
}

function normalizeHost(value: string): string | null {
  const host = value.trim().toLowerCase().replace(/^\*\./, "").replace(/^\.+/, "").replace(/\/.*$/, "");
  if (!host || host.length > 253) return null;
  if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(host)) return null;
  if (host.split(".").some((label) => label.length > 63)) return null;
  return host;
}

export function normalizeFilter(filter: UrlFilter): UrlFilter | null {
  if (!filter || typeof filter.value !== "string") return null;
  if (filter.type === "contains") {
    const value = filter.value.trim();
    return value && value.length <= 255 ? { type: "contains", value } : null;
  }
  const host = normalizeHost(filter.value);
  return host ? { type: filter.type, value: host } : null;
}

/** Bir adresin kurallardan herhangi biriyle eşleşip eşleşmediğini söyler. */
export function matchesUrl(filters: UrlFilter[], address: string): boolean {
  let url: URL;
  try { url = new URL(address); } catch { return false; }
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  const host = url.hostname.toLowerCase();
  const href = url.href.toLowerCase();
  return filters.some((filter) => {
    if (filter.type === "host") return host === filter.value;
    if (filter.type === "domain") return host === filter.value || host.endsWith(`.${filter.value}`);
    return href.includes(filter.value.toLowerCase());
  });
}

function validateRule(rule: ContentRule, seen: Set<string>): string | null {
  if (!rule || typeof rule !== "object") return "Kural bir nesne olmalı.";
  if (typeof rule.id !== "string" || !ID_RE.test(rule.id)) return "Kural kimliği geçersiz.";
  if (seen.has(rule.id)) return `Kural kimliği yineleniyor: ${rule.id}`;
  seen.add(rule.id);
  if (typeof rule.label !== "string" || !rule.label.trim() || rule.label.length > 80) return "Kural etiketi 1–80 karakter olmalı.";
  if (!Array.isArray(rule.urls) || rule.urls.length === 0 || rule.urls.length > 20) return "Kurala 1–20 adres filtresi girin.";
  for (const filter of rule.urls) if (!normalizeFilter(filter)) return `Geçersiz adres filtresi: ${String((filter as UrlFilter)?.value ?? "")}`;
  if (rule.css !== undefined && (typeof rule.css !== "string" || rule.css.length > CSS_MAX)) return "Kural CSS'i geçersiz veya çok uzun.";
  if (rule.hide !== undefined) {
    if (!Array.isArray(rule.hide) || rule.hide.length > 200) return "Gizlenecek seçici listesi geçersiz.";
    for (const selector of rule.hide) {
      if (typeof selector !== "string" || !selector.trim() || selector.length > 300) return "Gizleme seçicisi geçersiz.";
      // Defense in depth: never let a selector smuggle a second rule set.
      if (/[{}<>]/.test(selector)) return "Gizleme seçicisi { } < > içeremez.";
    }
  }
  if (rule.css && /<\/style|@import|expression\(/i.test(rule.css)) return "CSS güvenli olmayan bir öğe içeriyor.";
  return null;
}

export function validateExtension(value: unknown): ExtensionResult {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return fail("json", "Eklenti bir JSON nesnesi olmalı.");
  const raw = value as Record<string, unknown>;
  if (raw.format !== EXTENSION_FORMAT) return fail("format", `Bu dosya BabelOS eklentisi değil (format: ${String(raw.format ?? "yok")}).`);
  if (raw.version !== EXTENSION_VERSION) return fail("version", `Desteklenmeyen eklenti sürümü: ${String(raw.version)}.`);
  const id = typeof raw.id === "string" ? raw.id.trim() : "";
  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  if (!ID_RE.test(id)) return fail("fields", "Eklenti kimliği geçersiz.");
  if (!name || name.length > EXT_NAME_MAX) return fail("fields", `Eklenti adı 1–${EXT_NAME_MAX} karakter olmalı.`);
  if (typeof raw.icon === "string" && raw.icon.length > 4) return fail("fields", "Simge en fazla 4 karakter olabilir.");
  if (typeof raw.desc === "string" && raw.desc.length > EXT_DESC_MAX) return fail("fields", "Açıklama çok uzun.");
  const kind = raw.kind;
  if (kind !== "rules" && kind !== "script") return fail("fields", "kind alanı \"rules\" veya \"script\" olmalı.");
  if (raw.signature !== undefined && (typeof raw.signature !== "object" || raw.signature === null || Array.isArray(raw.signature))) {
    return fail("fields", "İmza bloğu bir nesne olmalı.");
  }
  const signature = raw.signature ? (raw.signature as SignatureBlock) : undefined;
  // Alan yoksa normalize sırasında EKLENMEZ: imza ham JSON üzerinden
  // doğrulanır, eklenen alan imzayı bozardı. Yok sayma karşılaştırmada.
  if (raw.packageVersion !== undefined && (typeof raw.packageVersion !== "string" || !PACKAGE_VERSION_RE.test(raw.packageVersion))) {
    return fail("fields", "packageVersion alanı X.Y.Z biçiminde olmalı (örn. 1.2.3).");
  }
  const packageVersion = typeof raw.packageVersion === "string" ? raw.packageVersion : undefined;

  if (kind === "rules") {
    if (!Array.isArray(raw.rules) || raw.rules.length === 0) return fail("rules", "Kural eklentisi en az bir kural içermeli.");
    if (raw.rules.length > 12) return fail("rules", "En fazla 12 kural destekleniyor.");
    const seen = new Set<string>();
    for (const rule of raw.rules as ContentRule[]) {
      const problem = validateRule(rule, seen);
      if (problem) return fail("rules", problem);
    }
    if (raw.script !== undefined) return fail("fields", "Kural eklentisi betik içeremez.");
    const size = new TextEncoder().encode(JSON.stringify(raw.rules)).length;
    if (size > MAX_EXTENSION_BYTES) return fail("size", "Kural eklentisi 128 KB sınırını aşıyor.");
    return { ok: true, extension: {
      format: EXTENSION_FORMAT, version: EXTENSION_VERSION, id, name,
      icon: typeof raw.icon === "string" && raw.icon.trim() ? raw.icon.trim() : "🧩",
      desc: typeof raw.desc === "string" ? raw.desc.trim() : "",
      kind, rules: raw.rules as ContentRule[],
      provider: typeof raw.provider === "string" ? raw.provider.slice(0, 60) : "bilinmiyor",
      createdAt: typeof raw.createdAt === "number" ? raw.createdAt : Date.now(),
      ...(packageVersion ? { packageVersion } : {}),
      ...(signature ? { signature } : {}),
    } };
  }

  // kind === "script"
  const script = typeof raw.script === "string" ? raw.script : "";
  if (!script.trim()) return fail("fields", "Betik eklentisi bir script alanı içermeli.");
  if (script.length > SCRIPT_MAX) return fail("permission", `Betik 64 KB sınırını aşıyor (${Math.ceil(script.length / 1024)} KB).`);
  if (!Array.isArray(raw.matches) || raw.matches.length === 0 || raw.matches.length > 20) return fail("fields", "Betik için 1–20 adres kalıbı gerekli.");
  const matches: string[] = [];
  for (const pattern of raw.matches) {
    const normalized = typeof pattern === "string" ? normalizeHost(pattern.replace(/^(?:\*:\/\/\/|\*:\/\/)/, "").replace(/\/\*$/, "")) : null;
    if (!normalized) return fail("fields", `Geçersiz adres kalıbı: ${String(pattern)}`);
    matches.push(normalized);
  }
  if (typeof raw.permissionNote !== "string" || raw.permissionNote.trim().length < 10) {
    return fail("permission", "Betik eklentileri kurulmadan önce açık bir izin metni (permissionNote) göstermek zorundadır.");
  }
  return { ok: true, extension: {
    format: EXTENSION_FORMAT, version: EXTENSION_VERSION, id, name,
    icon: typeof raw.icon === "string" && raw.icon.trim() ? raw.icon.trim() : "🧩",
    desc: typeof raw.desc === "string" ? raw.desc.trim() : "",
    kind, script, matches, permissionNote: raw.permissionNote.trim().slice(0, 300),
    provider: typeof raw.provider === "string" ? raw.provider.slice(0, 60) : "bilinmiyor",
    createdAt: typeof raw.createdAt === "number" ? raw.createdAt : Date.now(),
    ...(packageVersion ? { packageVersion } : {}),
    ...(signature ? { signature } : {}),
  } };
}

export function parseExtension(text: string): ExtensionResult {
  if (text.length > MAX_EXTENSION_BYTES * 4) return fail("size", "Dosya çok büyük; eklentiler en fazla 512 KB JSON olabilir.");
  let value: unknown;
  try { value = JSON.parse(text); }
  catch { return fail("json", "Dosya geçerli JSON değil. Bozuk veya yarım indirilmiş olabilir."); }
  return validateExtension(value);
}

export function serializeExtension(extension: ExtensionManifest): string {
  return JSON.stringify(extension, null, 2);
}

export function extensionFileName(extension: ExtensionManifest): string {
  return `${extension.id}.bext`;
}

/** Etkin kural listesini üretir (kapalı kurallar atlanır). */
export function activeRules(extension: ExtensionManifest): ContentRule[] {
  return extension.kind === "rules" ? (extension.rules ?? []).filter((rule) => rule.enabled !== false) : [];
}

/** Bir adres için uygulanacak kural ve gizleme seçicilerini döndürür. */
export function rulesForAddress(extensions: ExtensionManifest[], address: string): { extension: ExtensionManifest; rule: ContentRule }[] {
  const out: { extension: ExtensionManifest; rule: ContentRule }[] = [];
  for (const extension of extensions) {
    for (const rule of activeRules(extension)) {
      if (matchesUrl(rule.urls, address)) out.push({ extension, rule });
    }
  }
  return out;
}

/** Betik eklentisinin bu adreste çalışıp çalışmayacağını söyler. */
export function scriptRunsOn(extension: ExtensionManifest, address: string): boolean {
  if (extension.kind !== "script" || !extension.matches) return false;
  return matchesUrl(extension.matches.map((value) => ({ type: "domain" as const, value })), address);
}

/** Örnek/üretici kolaylığı: eksik alanları doldurup doğrular. */
export function createExtensionManifest(input: {
  id: string;
  name: string;
  icon?: string;
  desc?: string;
  kind?: ExtensionKind;
  rules?: ContentRule[];
  script?: string;
  matches?: string[];
  permissionNote?: string;
  provider?: string;
  packageVersion?: string;
  signature?: SignatureBlock;
}): ExtensionManifest {
  const kind = input.kind ?? (input.script ? "script" : "rules");
  const candidate: ExtensionManifest = {
    format: EXTENSION_FORMAT,
    version: EXTENSION_VERSION,
    id: input.id,
    name: input.name,
    icon: input.icon ?? "🧩",
    desc: input.desc ?? "",
    kind,
    rules: kind === "rules" ? input.rules ?? [] : undefined,
    script: kind === "script" ? input.script : undefined,
    matches: kind === "script" ? input.matches : undefined,
    permissionNote: kind === "script" ? input.permissionNote : undefined,
    provider: input.provider ?? "BabelOS",
    createdAt: Date.now(),
    ...(input.packageVersion ? { packageVersion: input.packageVersion } : {}),
    ...(input.signature ? { signature: input.signature } : {}),
  };
  const checked = validateExtension(candidate);
  if (!checked.ok || !checked.extension) throw new Error(checked.error?.message ?? "Geçersiz eklenti.");
  return checked.extension;
}
