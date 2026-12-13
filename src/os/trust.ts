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
  type Verification,
} from "./signing";

const IDENTITY_KEY = "babelos.publisher.v1";
const TRUST_KEY = "babelos.trustedkeys.v1";

interface TrustState {
  identity: PublisherIdentity | null;
  trusted: PublisherKeyFile[];
  createIdentity: (name: string) => Promise<PublisherIdentity>;
  forgetIdentity: () => void;
  trustKey: (key: PublisherKeyFile) => { ok: boolean; message: string };
  revoke: (keyId: string) => void;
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

/** Belgeyi, mevcut güven deposuna göre doğrular. */
export async function verifyWithTrust(document: Record<string, unknown>): Promise<Verification> {
  const keys = new Set(useTrust.getState().trusted.map((key) => key.keyId));
  return verifyDocument(document, keys);
}
