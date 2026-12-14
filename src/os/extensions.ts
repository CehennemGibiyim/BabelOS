/* ------------------------------------------------------------------ *
 *  BabelOS · Eklenti deposu (kur/kaldır/aç-kapat + masaüstü köprüsü)
 *  Saf doğrulama extensionPackage.ts'te. Burada tarayıcı ve yerel
 *  masaüstü kabuğuyla konuşulur.
 * ------------------------------------------------------------------ */

import { create } from "zustand";
import { useOS } from "./store";
import { parseJsonObject, signDocument, type PublisherIdentity, type Verification } from "./signing";
import { verifyWithTrust, useTrust } from "./trust";
import { desktopSyncPlan, scriptConsentText, signerKeyIdFrom } from "./extensionPolicy";
import {
  extensionFileName,
  mergeRuleEnableStates,
  packageVersionOf,
  parseExtension,
  validateExtension,
  serializeExtension,
  type ExtensionManifest,
  type ExtensionResult,
} from "./extensionPackage";

export interface InstalledExtension extends ExtensionManifest {
  installedAt: number;
  enabled: boolean;
  /** Bu eklenti yerel masaüstü kabuğuna yüklendi mi? (yalnızca script modu) */
  desktopLoaded?: boolean;
  /** Kurulumda imza doğrulamasının sonucu. */
  signatureState?: ExtensionSignatureState;
  signer?: string;
  /** İmzalayan anahtarın parmak izi: iptal sonradan da uygulanabilsin diye saklanır. */
  signerKeyId?: string;
  /** Güncellemeyle değiştiğinde ilk kurulum korunur, bu alan güncellenir. */
  updatedAt?: number;
}

const KEY = "babelos.extensions.v1";

/** Kurulumdaki imza durumu (eklenti listesinde gösterilir). */
export type ExtensionSignatureState = "unsigned" | "valid" | "trusted";

function load(): InstalledExtension[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as InstalledExtension[]).filter((e) => e && typeof e.id === "string") : [];
  } catch {
    return [];
  }
}

function persist(apps: InstalledExtension[]) {
  try { localStorage.setItem(KEY, JSON.stringify(apps)); } catch { /* kota */ }
}

interface ExtensionState {
  extensions: InstalledExtension[];
  install: (extension: InstalledExtension) => void;
  uninstall: (id: string) => void;
  setEnabled: (id: string, enabled: boolean) => void;
  setRuleEnabled: (id: string, ruleId: string, enabled: boolean) => void;
  patch: (id: string, changes: Partial<InstalledExtension>) => void;
}

export const useExtensions = create<ExtensionState>((set, get) => ({
  extensions: load(),
  install: (extension) => {
    const extensions = [...get().extensions.filter((e) => e.id !== extension.id), extension];
    persist(extensions);
    set({ extensions });
  },
  uninstall: (id) => {
    const extensions = get().extensions.filter((e) => e.id !== id);
    persist(extensions);
    set({ extensions });
  },
  setEnabled: (id, enabled) => {
    const extensions = get().extensions.map((e) => (e.id === id ? { ...e, enabled } : e));
    persist(extensions);
    set({ extensions });
  },
  setRuleEnabled: (id, ruleId, enabled) => {
    const extensions = get().extensions.map((e) => (e.id === id && e.rules
      ? { ...e, rules: e.rules.map((r) => (r.id === ruleId ? { ...r, enabled } : r)) }
      : e));
    persist(extensions);
    set({ extensions });
  },
  patch: (id, changes) => {
    const extensions = get().extensions.map((e) => (e.id === id ? { ...e, ...changes } : e));
    persist(extensions);
    set({ extensions });
  },
}));

/* ---------------------- yerel masaüstü köprüsü ---------------------- */

export interface NativeExtensionBridge {
  webview?: boolean;
  extensions?: {
    load: (manifest: ExtensionManifest & { signerKeyId?: string }) => Promise<{ ok: boolean; id?: string; error?: string }>;
    remove: (id: string) => Promise<{ ok: boolean; error?: string }>;
    setEnabled: (id: string, enabled: boolean) => Promise<{ ok: boolean; error?: string }>;
    list: () => Promise<{ ok: boolean; ids?: string[] }>;
    /** İptal edilmiş anahtar parmak izleri ana sürüme yazılır; açılışta da uygulanır. */
    setRevokedKeys: (keyIds: string[]) => Promise<{ ok: boolean; error?: string }>;
  };
}

export function nativeExtensions(): NativeExtensionBridge["extensions"] | undefined {
  const bridge = (window as Window & { babelNative?: NativeExtensionBridge }).babelNative;
  return bridge?.extensions;
}

export const canLoadScriptExtensions = () => Boolean(nativeExtensions());

/** Kurulum: betik eklentileri yalnızca kullanıcı izniyle ve yerel kabukta yüklenir. */
export async function installExtension(
  manifest: ExtensionManifest,
  consent = false,
  verification?: Verification,
): Promise<{ ok: boolean; message: string }> {
  // Aynı kimlik zaten kuruluysa bu bir güncellemedir: kullanıcı durumu korunur
  // (etkinlik, kural tercihleri, ilk kurulum tarihi); içerik yenilenir.
  const previous = useExtensions.getState().extensions.find((entry) => entry.id === manifest.id);
  const previousVersion = previous ? packageVersionOf(previous) : undefined;
  const rules = manifest.kind === "rules" ? mergeRuleEnableStates(previous?.rules, manifest.rules ?? []) : undefined;
  const installed: InstalledExtension = {
    ...manifest,
    ...(rules ? { rules } : {}),
    installedAt: previous?.installedAt ?? Date.now(),
    enabled: previous?.enabled ?? true,
    ...(previous ? { updatedAt: Date.now() } : {}),
    ...(verification && (verification.status === "valid" || verification.status === "trusted")
      ? { signatureState: verification.status, signer: verification.signer, ...(signerKeyIdFrom(verification) ? { signerKeyId: signerKeyIdFrom(verification) } : {}) }
      : {}),
  };
  if (manifest.kind === "script") {
    if (!canLoadScriptExtensions()) {
      // Web demosunda betik eklentileri çalıştırılmaz; kurulum reddedilir (yanlış güven vermemek için).
      return { ok: false, message: "Betik eklentileri yalnızca yerel BabelOS masaüstü kabuğunda çalışır. Web demosunda kural tabanlı eklentiler kullanılabilir." };
    }
    if (!consent) return { ok: false, message: "Betik eklentisi için açık izin gerekli." };
    const bridge = nativeExtensions()!;
    // Parmak izi de diske yazılır: iptal sonradan da uygulanabilsin diye.
    const res = await bridge
      .load({ ...manifest, ...(installed.signerKeyId ? { signerKeyId: installed.signerKeyId } : {}) })
      .catch((e: unknown) => ({ ok: false, error: e instanceof Error ? e.message : String(e) }));
    if (!res.ok) return { ok: false, message: `Eklenti yüklenemedi: ${res.error ?? "bilinmeyen hata"}` };
    installed.desktopLoaded = true;
    if (installed.enabled === false) {
      // Yükleme betiği ana süreçte yeniden kaydeder; kullanıcı kapalı tuttuysa hemen bırakılır.
      await nativeExtensions()?.setEnabled(installed.id, false).catch(() => undefined);
    }
  }
  useExtensions.getState().install(installed);
  const updated = previousVersion !== undefined;
  useOS.getState().addLog(
    verification && verification.status !== "unsigned" ? "ok" : "warn",
    updated
      ? `eklenti güncellendi: ${manifest.name} · v${previousVersion} → v${packageVersionOf(installed)}`
      : `eklenti kuruldu: ${manifest.name} (${manifest.kind}) · ${verification?.status ?? "unsigned"}`,
  );
  // Exactly one notification per install, regardless of which surface started it.
  useOS.getState().notify(
    updated ? `${manifest.name} güncellendi` : `${manifest.name} kuruldu`,
    updated
      ? `v${previousVersion} → v${packageVersionOf(installed)} · etkinlik durumu ve kural tercihleri korundu.`
      : manifest.kind === "script" ? "Yerel kabuğa yüklendi; yalnızca izin verilen sitelerde çalışır." : "Kural tabanlı eklenti etkin.",
    "🧩",
    "ok",
  );
  return { ok: true, message: updated ? `${manifest.name} güncellendi.` : `${manifest.name} kuruldu.` };
}

export async function removeExtension(id: string): Promise<void> {
  const ext = useExtensions.getState().extensions.find((e) => e.id === id);
  if (ext?.kind === "script") await nativeExtensions()?.remove(id).catch(() => undefined);
  useExtensions.getState().uninstall(id);
  useOS.getState().addLog("warn", `eklenti kaldırıldı: ${ext?.name ?? id}`);
}

export function setExtensionEnabled(id: string, enabled: boolean): void {
  const ext = useExtensions.getState().extensions.find((e) => e.id === id);
  useExtensions.getState().setEnabled(id, enabled);
  if (ext?.kind === "script") void nativeExtensions()?.setEnabled(id, enabled).catch(() => undefined);
}

/**
 * Masaüstü köprüsünü güven deposuyla eşitler:
 * - iptal listesi ana sürüme yazılır (yeniden başlatmada da uygulanır),
 * - iptal edilmiş veya kullanıcının kapattığı betik eklentileri bırakılır.
 * Web demosunda köprü yoktur; iş yapmaz.
 */
export function syncDesktopPolicy(): void {
  const bridge = nativeExtensions();
  if (!bridge) return;
  const plan = desktopSyncPlan(
    useExtensions.getState().extensions,
    new Set(useTrust.getState().revoked.map((entry) => entry.keyId)),
  );
  void bridge.setRevokedKeys(plan.revokedKeyIds).catch(() => undefined);
  for (const entry of plan.scriptEnabled) {
    void bridge.setEnabled(entry.id, entry.enabled).catch(() => undefined);
  }
}

// Güven deposu değiştiğinde (iptal / iptali geri alma) ve ilk açılışta eşitle:
// ana süreç ile renderer politikası aynı kalır. Köprü yüzeyiyle uyumsuzluk
// (eski preload) açılışı durdurmasın diye çağrılar korumalıdır.
const safeSyncDesktopPolicy = () => {
  try {
    syncDesktopPolicy();
  } catch (error) {
    console.warn("masaüstü politikası eşitlenemedi:", error);
  }
};
useTrust.subscribe(safeSyncDesktopPolicy);
safeSyncDesktopPolicy();

export function downloadExtension(manifest: ExtensionManifest): void {
  try {
    const blob = new Blob([serializeExtension(manifest)], { type: "application/json" });
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = extensionFileName(manifest);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 4000);
  } catch { /* indirme engelliyse sessizce geç */ }
}

/**
 * İmza kapısı (paketlerle aynı): geçersiz/iptal edilmiş imza reddedilir,
 * güvenilmeyen imza onay ister, imzasız eklenti "imzasız" olarak kurulur.
 */
export async function installFromExtensionText(
  text: string,
  consent = false,
): Promise<{ result: ExtensionResult; installed: boolean; verification: Verification; rejected?: string }> {
  const result = parseExtension(text);
  const rawDocument = parseJsonObject(text);
  if (!result.ok || !result.extension || !rawDocument) return { result, installed: false, verification: { status: "unsigned" } };
  let verification: Verification = { status: "unsigned" };
  try {
    // Verify the document exactly as it was signed, before normalization adds fields.
    verification = await verifyWithTrust(rawDocument);
  } catch {
    verification = { status: "invalid", reason: "İmza doğrulanamadı." };
  }
  const name = result.extension.name;
  if (verification.status === "revoked") {
    useOS.getState().addLog("err", `iptal edilmiş anahtar: eklenti ${name}`);
    useOS.getState().notify("Eklenti reddedildi", `Yayıncı anahtarı iptal edilmiş (${verification.signer ?? "bilinmiyor"}).`, "🧩", "err");
    return { result, installed: false, verification, rejected: verification.reason };
  }
  if (verification.status === "invalid") {
    useOS.getState().addLog("err", `geçersiz imza: eklenti ${name}`);
    useOS.getState().notify("Eklenti reddedildi", `İmza geçersiz: ${verification.reason ?? "içerik değiştirilmiş olabilir."}`, "🧩", "err");
    return { result, installed: false, verification, rejected: verification.reason };
  }
  if (verification.status === "valid") {
    const ok = window.confirm(`${name}\n\nYayıncı: ${verification.signer ?? "bilinmiyor"}\nAnahtar: ${verification.keyId?.slice(0, 16)}…\n\nBu yayıncı güvenilenler listesinde değil. Eklenti yine de kurulsun mu?`);
    if (!ok) return { result, installed: false, verification, rejected: "Kullanıcı güvenilmeyen yayıncıyı reddetti." };
  }
  const installed = await installExtension(result.extension, consent, verification);
  return { result, installed: installed.ok, verification, ...(installed.ok ? {} : { rejected: installed.message }) };
}

/** Eklentiyi yayıncı anahtarıyla imzalar; `.bext` dosyası imzayla birlikte indirilir. */
export async function signExtension(manifest: ExtensionManifest, identity: PublisherIdentity): Promise<ExtensionManifest> {
  const unsigned = { ...manifest } as Record<string, unknown>;
  delete unsigned.signature;
  const block = await signDocument(unsigned, identity);
  const signed: ExtensionManifest = { ...manifest, signature: block };
  const checked = validateExtension(signed);
  if (!checked.ok || !checked.extension) throw new Error(checked.error?.message ?? "Eklenti doğrulanamadı.");
  return checked.extension;
}

export async function signAndDownloadExtension(manifest: ExtensionManifest, identity: PublisherIdentity): Promise<void> {
  const signed = await signExtension(manifest, identity);
  downloadExtension(signed);
  useOS.getState().addLog("ok", `eklenti imzalandı: ${signed.name} (${identity.name})`);
}

export function pickExtensionFile(onDone?: (installed: boolean) => void): void {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".bext,application/json";
  input.addEventListener("change", () => {
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 512 * 1024) {
      useOS.getState().notify("Eklenti çok büyük", "En fazla 512 KB boyutunda .bext seç.", "🧩", "err");
      onDone?.(false);
      return;
    }
    void file.text().then(async (text) => {
      const parsed = parseExtension(text);
      if (!parsed.ok || !parsed.extension) {
        useOS.getState().notify("Eklenti kurulamadı", parsed.error?.message ?? "Geçersiz eklenti.", "🧩", "err");
        onDone?.(false);
        return;
      }
      // Script extensions require an explicit confirmation dialog at this point.
      if (parsed.extension.kind === "script") {
        if (!window.confirm(scriptConsentText(parsed.extension.name, parsed.extension.permissionNote))) {
          onDone?.(false);
          return;
        }
      }
      const outcome = await installFromExtensionText(text, true);
      if (!outcome.installed) {
        const declined = outcome.verification.status === "valid";
        useOS.getState().notify(
          declined ? "Kurulum iptal edildi" : "Eklenti kurulamadı",
          declined ? "Güvenilmeyen yayıncı reddedildi." : outcome.rejected ?? "Eklenti yüklenemedi.",
          "🧩",
          declined ? "warn" : "err",
        );
      }
      onDone?.(outcome.installed);
    });
  });
  input.click();
}
