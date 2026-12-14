/* ------------------------------------------------------------------ *
 *  BabelOS · Yayıncı imzası (Ed25519 değil, ECDSA P-256)
 *  Neden P-256: WebCrypto'da Chrome, Firefox ve Safari'de yaygın destekli;
 *  Ed25519 desteği tarayıcılar arasında henüz tutarlı değil.
 *
 *  İmzalanan veri: paketin `signature` alanı hariç kanonik JSON'u.
 *  Bu modül DOM'a dokunmaz; tarayıcıda ve Node testlerinde aynı çalışır.
 * ------------------------------------------------------------------ */

const ALG = "ECDSA";
const CURVE = "P-256";
const HASH = "SHA-256";

export interface SignatureBlock {
  alg: "ecdsa-p256-sha256";
  /** Base64 ham (uncompressed) açık anahtar: 65 bayt. */
  publicKey: string;
  /** Base64 sağlayıcı imzası: 64 bayt (r||s). */
  signature: string;
  /** İnsan okunur yayıncı adı. */
  signer: string;
  /** ISO zaman damgası. */
  signedAt: string;
  /** Anahtar parmak izi (SHA-256 ilk 16 bayt, hex). */
  keyId: string;
}

export type VerificationStatus = "unsigned" | "valid" | "trusted" | "invalid" | "revoked";

export interface Verification {
  status: VerificationStatus;
  signer?: string;
  keyId?: string;
  signedAt?: string;
  reason?: string;
}

/* ------------------------------ base64 ------------------------------ */

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function bytesToB64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2];
    out += B64[a >> 2];
    out += B64[((a & 3) << 4) | ((b ?? 0) >> 4)];
    out += b === undefined ? "=" : B64[((b & 15) << 2) | ((c ?? 0) >> 6)];
    out += c === undefined ? "=" : B64[c & 63];
  }
  return out;
}

/** WebCrypto BufferSource tipi için ArrayBuffer'a kopyalar. */
function bufferSource(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return copy;
}

export function b64ToBytes(value: string): Uint8Array | null {
  if (typeof value !== "string" || !/^[A-Za-z0-9+/]*={0,2}$/.test(value) || value.length % 4 !== 0) return null;
  const clean = value.replace(/=+$/, "");
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    const n = [0, 1, 2, 3].map((offset) => clean[i + offset]).map((ch) => (ch === undefined ? -1 : B64.indexOf(ch)));
    if (n[0] < 0 || n[1] < 0) return null;
    bytes.push((n[0] << 2) | (n[1] >> 4));
    if (n[2] >= 0) bytes.push(((n[1] & 15) << 4) | (n[2] >> 2));
    if (n[3] >= 0) bytes.push(((n[2] & 3) << 6) | n[3]);
  }
  return new Uint8Array(bytes);
}

function toHex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/* --------------------------- kanonik JSON --------------------------- */

/** Anahtarları sıralı, boşluk içermeyen deterministik JSON. */
export function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map((item) => canonical(item)).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
}

/**
 * Metni JSON nesnesi olarak okur. İmza doğrulaması HER ZAMAN bu ham nesne
 * üzerinde yapılmalıdır: doğrulama/normalleştirme sırasında eklenen alanlar
 * (ör. createdAt, varsayılan provider) imzayı bozar.
 */
export function parseJsonObject(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** İmzalanacak gövde: `signature` alanı hariç tüm paket. */
export function signedPayload(document: Record<string, unknown>): Uint8Array {
  const { signature: _ignored, ...rest } = document;
  return new TextEncoder().encode(canonical(rest));
}

/* ------------------------------ anahtarlar ------------------------------ */

export interface PublisherIdentity {
  name: string;
  publicKey: string;
  keyId: string;
  /** JWK. Yerel olarak saklanır; donanım koruması yoktur. */
  privateKey: JsonWebKey;
  createdAt: number;
}

export async function generatePublisherIdentity(name: string): Promise<PublisherIdentity> {
  const pair = await crypto.subtle.generateKey({ name: ALG, namedCurve: CURVE }, true, ["sign", "verify"]);
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const privateKey = await crypto.subtle.exportKey("jwk", pair.privateKey);
  const cleanName = name.trim().slice(0, 48) || "İsimsiz yayıncı";
  return {
    name: cleanName,
    publicKey: bytesToB64(raw),
    keyId: await keyIdFor(raw),
    privateKey,
    createdAt: Date.now(),
  };
}

export async function keyIdFor(rawPublicKey: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest(HASH, bufferSource(rawPublicKey)));
  return toHex(digest.slice(0, 16));
}

async function importPublic(raw: Uint8Array): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", bufferSource(raw), { name: ALG, namedCurve: CURVE }, false, ["verify"]);
}

/* ------------------------------ imzalama ------------------------------ */

export async function signDocument(document: Record<string, unknown>, identity: PublisherIdentity): Promise<SignatureBlock> {
  const privateKey = await crypto.subtle.importKey(
    "jwk", identity.privateKey,
    { name: ALG, namedCurve: CURVE }, false, ["sign"],
  );
  const signature = new Uint8Array(await crypto.subtle.sign({ name: ALG, hash: HASH }, privateKey, bufferSource(signedPayload(document))));
  return {
    alg: "ecdsa-p256-sha256",
    publicKey: identity.publicKey,
    signature: bytesToB64(signature),
    signer: identity.name,
    signedAt: new Date().toISOString(),
    keyId: identity.keyId,
  };
}

/**
 * İmzayı doğrular.
 * - `trustedKeys`: imza geçerliyse "trusted" (yoksa "valid")
 * - `revokedKeys`: imza geçerli olsa bile "revoked" — kurulum reddedilir
 * Bozuk/eksik imza her zaman "invalid".
 */
export async function verifyDocument(
  document: Record<string, unknown>,
  trustedKeys: Set<string> = new Set(),
  revokedKeys: Set<string> = new Set(),
): Promise<Verification> {
  const block = document.signature;
  if (block === undefined) return { status: "unsigned" };
  if (!block || typeof block !== "object") return { status: "invalid", reason: "İmza bloğu bozuk." };
  const sig = block as Partial<SignatureBlock>;
  if (sig.alg !== "ecdsa-p256-sha256") return { status: "invalid", reason: "Bilinmeyen imza algoritması." };
  if (typeof sig.publicKey !== "string" || typeof sig.signature !== "string" || typeof sig.signer !== "string") {
    return { status: "invalid", reason: "İmza alanları eksik." };
  }
  const rawKey = b64ToBytes(sig.publicKey);
  const rawSig = b64ToBytes(sig.signature);
  if (!rawKey || rawKey.length !== 65 || rawKey[0] !== 4) return { status: "invalid", reason: "Açık anahtar biçimi geçersiz." };
  if (!rawSig || rawSig.length !== 64) return { status: "invalid", reason: "İmza uzunluğu geçersiz." };
  const keyId = await keyIdFor(rawKey);
  if (typeof sig.keyId === "string" && sig.keyId !== keyId) return { status: "invalid", reason: "Anahtar parmak izi uyuşmuyor." };
  let ok = false;
  try {
    const key = await importPublic(rawKey);
    ok = await crypto.subtle.verify({ name: ALG, hash: HASH }, key, bufferSource(rawSig), bufferSource(signedPayload(document)));
  } catch {
    return { status: "invalid", reason: "İmza doğrulanamadı." };
  }
  if (!ok) return { status: "invalid", reason: "İçerik imzalandıktan sonra değiştirilmiş.", keyId, signer: sig.signer };
  // Revocation wins over trust: a revoked publisher can never produce an installable package again.
  if (revokedKeys.has(keyId)) return { status: "revoked", reason: "Yayıncı anahtarı iptal edilmiş.", keyId, signer: sig.signer };
  return {
    status: trustedKeys.has(keyId) ? "trusted" : "valid",
    signer: sig.signer,
    keyId,
    signedAt: typeof sig.signedAt === "string" ? sig.signedAt.slice(0, 32) : undefined,
  };
}

/* ------------------------------ .bkey dosyası ------------------------------ */

export const PUBLISHER_KEY_FORMAT = "babelos.publisher-key";

export interface PublisherKeyFile {
  format: typeof PUBLISHER_KEY_FORMAT;
  version: 1;
  name: string;
  publicKey: string;
  keyId: string;
  createdAt?: number;
}

export function publisherKeyFile(identity: PublisherIdentity): PublisherKeyFile {
  return {
    format: PUBLISHER_KEY_FORMAT,
    version: 1,
    name: identity.name,
    publicKey: identity.publicKey,
    keyId: identity.keyId,
    createdAt: identity.createdAt,
  };
}

export function parsePublisherKeyFile(text: string): { ok: true; key: PublisherKeyFile } | { ok: false; message: string } {
  let value: unknown;
  try { value = JSON.parse(text); } catch { return { ok: false, message: "Dosya geçerli JSON değil." }; }
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false, message: "Yayıncı anahtarı bir nesne olmalı." };
  const raw = value as Record<string, unknown>;
  if (raw.format !== PUBLISHER_KEY_FORMAT) return { ok: false, message: "Bu dosya BabelOS yayıncı anahtarı değil." };
  if (raw.version !== 1) return { ok: false, message: `Desteklenmeyen anahtar sürümü: ${String(raw.version)}.` };
  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  if (!name || name.length > 48) return { ok: false, message: "Yayıncı adı 1–48 karakter olmalı." };
  const key = typeof raw.publicKey === "string" ? b64ToBytes(raw.publicKey) : null;
  if (!key || key.length !== 65 || key[0] !== 4) return { ok: false, message: "Açık anahtar biçimi geçersiz." };
  if (typeof raw.keyId !== "string" || !/^[0-9a-f]{32}$/.test(raw.keyId)) return { ok: false, message: "Anahtar parmak izi geçersiz." };
  return { ok: true, key: { format: PUBLISHER_KEY_FORMAT, version: 1, name, publicKey: String(raw.publicKey), keyId: String(raw.keyId), createdAt: typeof raw.createdAt === "number" ? raw.createdAt : undefined } };
}

/** Anahtar dosyasındaki parmak izi gerçekten açık anahtara mı ait? */
export async function publisherKeyMatches(key: PublisherKeyFile): Promise<boolean> {
  const raw = b64ToBytes(key.publicKey);
  if (!raw) return false;
  return (await keyIdFor(raw)) === key.keyId;
}

export const verifyStatusLabel: Record<VerificationStatus, string> = {
  unsigned: "imzasız",
  valid: "imzalı (yayıncıya güvenilmiyor)",
  trusted: "imzalı · güvenilir yayıncı",
  invalid: "imza geçersiz",
  revoked: "imza geçerli · anahtar İPTAL EDİLMİŞ",
};
