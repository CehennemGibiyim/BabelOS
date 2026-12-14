/* ------------------------------------------------------------------ *
 *  BabelOS · Güven deposu
 *  - Bu cihazın yayıncı kimliği (özel anahtar localStorage'da, dışa
 *    aktarılmaz; dosya olarak indirilen .bkey yalnızca açık anahtardır)
 *  - Güvenilen yayıncı anahtarları (.bkey içe aktarma)
 *  İmza doğrulama signing.ts'te; burada yalnızca durum tutulur.
 * ------------------------------------------------------------------ */

import { create } from "zustand";
import {
  generatePublisherIdentity,
  parsePublisherKeyFile,
  publisherKeyFile,
  publisherKeyMatches,
  verifyDocument,
  type PublisherIdentity,
  type PublisherKeyFile,
  signDocument,
  type SignatureBlock,
  type Verification,
} from "./signing";

const IDENTITY_KEY = "babelos.publisher.v1";
const TRUST_KEY = "babelos.trustedkeys.v1";
/** İptal edilen anahtarlar: keyId → { at, name }. Kalıcıdır, kaldırılabilir. */
const REVOKED_KEY = "babelos.revokedkeys.v1";

export interface RevokedKey {
  keyId: string;
  name: string;
  at: number;
  /** İptal kaydı yerel mi, .brev dosyasından mı geldi? */
  source?: "local" | "imported";
}

interface TrustState {
  identity: PublisherIdentity | null;
  trusted: PublisherKeyFile[];
  revoked: RevokedKey[];
  createIdentity: (name: string) => Promise<PublisherIdentity>;
  forgetIdentity: () => void;
  trustKey: (key: PublisherKeyFile) => { ok: boolean; message: string };
  /** Güveni kaldırır (anahtar yeniden itibar kazanmaz; iptal ayrı bir işlemdir). */
  revoke: (keyId: string) => void;
  /** Anahtarı iptal eder: imzalı paketleri artık kurulamaz. */
  revokeKey: (key: { keyId: string; name: string }, source?: RevokedKey["source"]) => { ok: boolean; message: string };
  /** İptal kaydını siler (yalnızca kullanıcı kararıyla). */
  unrevoke: (keyId: string) => void;
}

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function validIdentity(value: unknown): PublisherIdentity | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<PublisherIdentity>;
  if (typeof raw.name !== "string" || typeof raw.publicKey !== "string" || typeof raw.keyId !== "string") return null;
  if (!raw.privateKey || typeof raw.privateKey !== "object") return null;
  return { name: raw.name.slice(0, 48), publicKey: raw.publicKey, keyId: raw.keyId, privateKey: raw.privateKey, createdAt: typeof raw.createdAt === "number" ? raw.createdAt : Date.now() };
}

export const useTrust = create<TrustState>((set, get) => ({
  identity: validIdentity(readJson<unknown>(IDENTITY_KEY)),
  trusted: (readJson<PublisherKeyFile[]>(TRUST_KEY) ?? []).filter((key) => key && typeof key.keyId === "string" && typeof key.publicKey === "string"),
  revoked: (readJson<RevokedKey[]>(REVOKED_KEY) ?? []).filter((entry) => entry && typeof entry.keyId === "string" && /^[0-9a-f]{32}$/.test(entry.keyId)),
  createIdentity: async (name) => {
    const identity = await generatePublisherIdentity(name);
    localStorage.setItem(IDENTITY_KEY, JSON.stringify(identity));
    set({ identity });
    return identity;
  },
  forgetIdentity: () => {
    localStorage.removeItem(IDENTITY_KEY);
    set({ identity: null });
  },
  trustKey: (key) => {
    if (get().trusted.some((existing) => existing.keyId === key.keyId)) {
      return { ok: false, message: "Bu yayıncı anahtarı zaten güveniliyor." };
    }
    const trusted = [...get().trusted, key];
    localStorage.setItem(TRUST_KEY, JSON.stringify(trusted));
    set({ trusted });
    return { ok: true, message: `${key.name} güvenilen yayıncı olarak eklendi.` };
  },
  revoke: (keyId) => {
    const trusted = get().trusted.filter((key) => key.keyId !== keyId);
    localStorage.setItem(TRUST_KEY, JSON.stringify(trusted));
    set({ trusted });
  },
  revokeKey: (key, source = "local") => {
    if (!/^[0-9a-f]{32}$/.test(key.keyId)) return { ok: false, message: "Anahtar parmak izi geçersiz." };
    if (get().revoked.some((entry) => entry.keyId === key.keyId)) return { ok: false, message: "Bu anahtar zaten iptal edilmiş." };
    const entry: RevokedKey = { keyId: key.keyId, name: key.name.slice(0, 48), at: Date.now(), source };
    const revoked = [...get().revoked, entry];
    localStorage.setItem(REVOKED_KEY, JSON.stringify(revoked));
    // A revoked key can never stay trusted.
    const trusted = get().trusted.filter((candidate) => candidate.keyId !== key.keyId);
    localStorage.setItem(TRUST_KEY, JSON.stringify(trusted));
    set({ revoked, trusted });
    return { ok: true, message: `${key.name} iptal edildi. Bu anahtarın imzaladığı paketler artık kurulamaz.` };
  },
  unrevoke: (keyId) => {
    const revoked = get().revoked.filter((entry) => entry.keyId !== keyId);
    localStorage.setItem(REVOKED_KEY, JSON.stringify(revoked));
    set({ revoked });
  },
}));

/** Kullanıcının kendi yayıncı anahtarını .bkey olarak indirir (yalnızca açık anahtar). */
export function downloadPublisherKey(identity: PublisherIdentity): void {
  try {
    const blob = new Blob([JSON.stringify(publisherKeyFile(identity), null, 2)], { type: "application/json" });
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = `${identity.keyId.slice(0, 8)}.bkey`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 4000);
  } catch { /* indirme engelliyse geç */ }
}

export async function importTrustedKey(text: string): Promise<{ ok: boolean; message: string }> {
  const parsed = parsePublisherKeyFile(text);
  if (!parsed.ok) return { ok: false, message: parsed.message };
  if (!(await publisherKeyMatches(parsed.key))) return { ok: false, message: "Anahtar parmak izi içerikle uyuşmuyor; dosya bozulmuş olabilir." };
  return useTrust.getState().trustKey(parsed.key);
}

/** Belgeyi, mevcut güven ve iptal deposuna göre doğrular. */
export async function verifyWithTrust(document: Record<string, unknown>): Promise<Verification> {
  const trustedKeys = new Set(useTrust.getState().trusted.map((key) => key.keyId));
  const revokedKeys = new Set(useTrust.getState().revoked.map((entry) => entry.keyId));
  return verifyDocument(document, trustedKeys, revokedKeys);
}

/* --------------------- iptal listesi (.brev) --------------------- */

export const REVOCATION_FORMAT = "babelos.revocations";

export interface RevocationFile {
  format: typeof REVOCATION_FORMAT;
  version: 1;
  publisher: string;
  revokedAt: string;
  keys: { keyId: string; name: string }[];
  /** İmzalı iptal bildirimi: yayıncı kendi anahtarıyla imzalar. */
  signature?: SignatureBlock;
}

/** İptal bildiriminin kendisi de imzalanabilir; imza doğrulanırsa kaynak güvenilir sayılır. */
export function createRevocationFile(identity: PublisherIdentity, keys: { keyId: string; name: string }[]): RevocationFile {
  return {
    format: REVOCATION_FORMAT,
    version: 1,
    publisher: identity.name,
    revokedAt: new Date().toISOString(),
    keys: keys.filter((key) => /^[0-9a-f]{32}$/.test(key.keyId)).slice(0, 50),
  };
}

export async function signRevocationFile(file: RevocationFile, identity: PublisherIdentity): Promise<RevocationFile> {
  const body = { ...file } as Record<string, unknown>;
  delete body.signature;
  return { ...file, signature: await signDocument(body, identity) };
}

export function downloadRevocationFile(file: RevocationFile): void {
  const blob = new Blob([JSON.stringify(file, null, 2)], { type: "application/json" });
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = `iptal-${file.publisher.replace(/\s+/g, "-").slice(0, 24)}.brev`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 4000);
}

export async function importRevocationFile(text: string): Promise<{ ok: boolean; message: string; added: number }> {
  let value: unknown;
  try { value = JSON.parse(text); } catch { return { ok: false, message: "Dosya geçerli JSON değil.", added: 0 }; }
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false, message: "İptal dosyası bir nesne olmalı.", added: 0 };
  const raw = value as Partial<RevocationFile>;
  if (raw.format !== REVOCATION_FORMAT) return { ok: false, message: "Bu dosya BabelOS iptal listesi değil.", added: 0 };
  if (raw.version !== 1) return { ok: false, message: "Desteklenmeyen iptal listesi sürümü.", added: 0 };
  if (!Array.isArray(raw.keys) || raw.keys.length === 0 || raw.keys.length > 50) return { ok: false, message: "İptal listesi 1–50 anahtar içermeli.", added: 0 };
  const verification = await verifyDocument(value as Record<string, unknown>, new Set(), new Set());
  const state = useTrust.getState();
  let added = 0;
  for (const key of raw.keys) {
    if (!key || typeof key.keyId !== "string" || !/^[0-9a-f]{32}$/.test(key.keyId)) continue;
    const result = state.revokeKey({ keyId: key.keyId, name: typeof key.name === "string" ? key.name : "bilinmeyen" }, "imported");
    if (result.ok) added += 1;
  }
  if (!added) return { ok: true, message: "Bu listedeki anahtarlar zaten iptal edilmiş.", added: 0 };
  const source = verification.status === "valid" || verification.status === "trusted"
    ? `imza doğrulandı (${verification.signer ?? "?"})`
    : "imza doğrulanmadı — yalnızca senin onayınla uygulandı";
  return { ok: true, message: `${added} anahtar iptal edildi · ${source}`, added };
}
