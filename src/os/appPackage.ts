/* ------------------------------------------------------------------ *
 *  BabelOS · Uygulama paketi (.bapp)
 *  Windows'taki setup.exe'nin karşılığı: tek dosya indirilir, çift
 *  tıklanır, doğrulanır, diske kurulur ve masaüstü kısayolu düşer.
 *  Bu modül saf tutulur (DOM yok) ki testler doğrudan koşabilsin.
 * ------------------------------------------------------------------ */

import type { CustomApp } from "./custom";
import type { SignatureBlock } from "./signing";

export const PACKAGE_FORMAT = "babelos.app";
export const PACKAGE_VERSION = 1;

export interface AppPackage {
  format: typeof PACKAGE_FORMAT;
  version: number;
  id: string;
  name: string;
  icon: string;
  desc: string;
  html: string;
  /** Kısayolun masaüstünde görünmesi isteniyor mu? */
  shortcut: boolean;
  /** Paketleyen sağlayıcı/araç etiketi, yalnızca bilgi. */
  provider: string;
  /** İsteğe bağlı yayıncı imzası (bkz. signing.ts). İçerik dışında tutulur. */
  signature?: SignatureBlock;
}

export type PackageErrorCode =
  | "format"
  | "version"
  | "fields"
  | "script"
  | "size"
  | "json";

export interface PackageResult {
  ok: boolean;
  app?: AppPackage;
  error?: { code: PackageErrorCode; message: string };
}

/** 512 KB üstü paketler kurulmaz: tarayıcı iframe'i ve localStorage için makul sınır. */
export const MAX_PACKAGE_BYTES = 512 * 1024;
export const MAX_NAME = 48;
export const MAX_DESC = 160;
const ID_RE = /^[a-z0-9][a-z0-9._-]{1,63}$/;
/** Kurulan uygulama yalnızca kendi HTML'i çalışır; şebeke erişimi yok. */
const BANNED_HTML = [/<script[^>]+\bsrc\s*=/i, /<iframe\b/i, /<object\b/i, /<embed\b/i, /<base\b/i, /<link\b[^>]+rel\s*=\s*["']?stylesheet/i];

export function packageIdFrom(name: string): string {
  const slug = name
    .toLocaleLowerCase("tr")
    .replace(/[çğıöşü]/g, (c) => ({ ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" }[c] ?? c))
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return slug.length >= 2 ? slug : `app-${Date.now().toString(36)}`;
}

function fail(code: PackageErrorCode, message: string): PackageResult {
  return { ok: false, error: { code, message } };
}

export function createPackage(input: {
  id?: string;
  name: string;
  icon?: string;
  desc?: string;
  html: string;
  shortcut?: boolean;
  provider?: string;
}): PackageResult {
  const name = input.name.trim().slice(0, MAX_NAME);
  if (!name) return fail("fields", "Uygulama adı boş olamaz.");
  const id = (input.id ?? packageIdFrom(name)).trim();
  if (!ID_RE.test(id)) return fail("fields", "Paket kimliği yalnızca küçük harf, rakam, nokta, tire içerebilir.");
  if (!input.html.trim()) return fail("fields", "Paket gövdesi (html) boş olamaz.");
  return validatePackage({
    format: PACKAGE_FORMAT,
    version: PACKAGE_VERSION,
    id,
    name,
    icon: (input.icon ?? "▣").slice(0, 4),
    desc: (input.desc ?? "").trim().slice(0, MAX_DESC),
    html: input.html,
    shortcut: input.shortcut !== false,
    provider: (input.provider ?? "BabelOS").slice(0, 60),
  });
}

export function validatePackage(value: unknown): PackageResult {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return fail("json", "Paket bir JSON nesnesi olmalı.");
  const raw = value as Record<string, unknown>;
  if (raw.format !== PACKAGE_FORMAT) return fail("format", `Bu dosya BabelOS uygulama paketi değil (format: ${String(raw.format ?? "yok")}).`);
  if (raw.version !== PACKAGE_VERSION) return fail("version", `Desteklenmeyen paket sürümü: ${String(raw.version)}. Bu sistem yalnızca sürüm ${PACKAGE_VERSION} kurar.`);
  const id = typeof raw.id === "string" ? raw.id.trim() : "";
  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  const html = typeof raw.html === "string" ? raw.html : "";
  if (!ID_RE.test(id)) return fail("fields", "Paket kimliği geçersiz.");
  if (!name || name.length > MAX_NAME) return fail("fields", `Uygulama adı 1–${MAX_NAME} karakter olmalı.`);
  if (typeof raw.icon === "string" ? raw.icon.length > 4 : raw.icon !== undefined) return fail("fields", "Simge en fazla 4 karakter olabilir.");
  if (typeof raw.desc === "string" && raw.desc.length > MAX_DESC) return fail("fields", "Açıklama çok uzun.");
  if (!html.trim()) return fail("fields", "Paket gövdesi boş.");
  if (new TextEncoder().encode(html).length > MAX_PACKAGE_BYTES) return fail("size", "Paket 512 KB sınırını aşıyor.");
  if (BANNED_HTML.some((re) => re.test(html))) return fail("script", "Paket harici betik, iframe veya harici stil içeriyor. Uygulamalar çevrimdışı ve kendi kendine yeterli olmalı.");
  // The signature is opaque here; trust decisions belong to signing.verifyDocument.
  if (raw.signature !== undefined && (typeof raw.signature !== "object" || raw.signature === null || Array.isArray(raw.signature))) {
    return fail("fields", "İmza bloğu bir nesne olmalı.");
  }
  return {
    ok: true,
    app: {
      format: PACKAGE_FORMAT,
      version: PACKAGE_VERSION,
      id,
      name,
      icon: typeof raw.icon === "string" && raw.icon.trim() ? raw.icon.trim() : "▣",
      desc: typeof raw.desc === "string" ? raw.desc.trim() : "",
      html,
      shortcut: raw.shortcut !== false,
      provider: typeof raw.provider === "string" ? raw.provider.slice(0, 60) : "bilinmiyor",
      ...(raw.signature ? { signature: raw.signature as SignatureBlock } : {}),
    },
  };
}

/** Dosyanın içeriğini (metin) paket olarak ayrıştırır. */
export function parsePackage(text: string): PackageResult {
  if (new TextEncoder().encode(text).length > MAX_PACKAGE_BYTES * 2) return fail("size", "Dosya çok büyük; paketler en fazla 1 MB JSON olabilir.");
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return fail("json", "Dosya geçerli JSON değil. Bozuk veya yarım indirilmiş olabilir.");
  }
  return validatePackage(value);
}

export function serializePackage(app: AppPackage): string {
  return JSON.stringify(app, null, 2);
}

/**
 * Diskteki güncel paketi (imza dahil) okur; kurulumda imzalı içerik
 * yeniden yazılmaz yoksa imza geçersiz olur.
 */
export function serializeSignedPackage(app: AppPackage & { signature: NonNullable<AppPackage["signature"]> }): string {
  return JSON.stringify(app, null, 2);
}

/** Paket kimliğini Fabrika uygulama kimliğiyle çakışmayacak biçime getirir. */
export function installedId(app: AppPackage, taken: (id: string) => boolean): string {
  let id = app.id;
  let n = 2;
  while (taken(id)) id = `${app.id}-${n++}`;
  return id;
}

export function toCustomApp(
  app: AppPackage,
  id = app.id,
  now = Date.now(),
  signature?: CustomApp["signature"],
  signer?: string,
  signerKeyId?: string,
): CustomApp {
  return {
    id,
    name: app.name,
    icon: app.icon,
    html: app.html,
    desc: app.desc,
    createdAt: now,
    provider: app.provider,
    shortcut: app.shortcut,
    source: "package",
    ...(signature ? { signature } : {}),
    ...(signer ? { signer } : {}),
    ...(signature && signerKeyId ? { signerKeyId } : {}),
  };
}

/** İndirilenler klasöründeki /apps/*.bapp dosya adı. */
export function packageFileName(app: AppPackage): string {
  return `${app.id}.bapp`;
}
