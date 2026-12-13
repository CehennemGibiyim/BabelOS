/* ------------------------------------------------------------------ *
 *  BabelOS · Eklenti deposu (kur/kaldır/aç-kapat + masaüstü köprüsü)
 *  Saf doğrulama extensionPackage.ts'te. Burada tarayıcı ve yerel
 *  masaüstü kabuğuyla konuşulur.
 * ------------------------------------------------------------------ */

import { create } from "zustand";
import { useOS } from "./store";
import {
  extensionFileName,
  parseExtension,
  serializeExtension,
  type ExtensionManifest,
  type ExtensionResult,
} from "./extensionPackage";

export interface InstalledExtension extends ExtensionManifest {
  installedAt: number;
  enabled: boolean;
  /** Bu eklenti yerel masaüstü kabuğuna yüklendi mi? (yalnızca script modu) */
  desktopLoaded?: boolean;
}

const KEY = "babelos.extensions.v1";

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
    load: (manifest: ExtensionManifest) => Promise<{ ok: boolean; id?: string; error?: string }>;
    remove: (id: string) => Promise<{ ok: boolean; error?: string }>;
    setEnabled: (id: string, enabled: boolean) => Promise<{ ok: boolean; error?: string }>;
    list: () => Promise<{ ok: boolean; ids?: string[] }>;
  };
}

export function nativeExtensions(): NativeExtensionBridge["extensions"] | undefined {
  const bridge = (window as Window & { babelNative?: NativeExtensionBridge }).babelNative;
  return bridge?.extensions;
}

export const canLoadScriptExtensions = () => Boolean(nativeExtensions());

/** Kurulum: betik eklentileri yalnızca kullanıcı izniyle ve yerel kabukta yüklenir. */
export async function installExtension(manifest: ExtensionManifest, consent = false): Promise<{ ok: boolean; message: string }> {
  const installed: InstalledExtension = { ...manifest, installedAt: Date.now(), enabled: true };
  if (manifest.kind === "script") {
    if (!canLoadScriptExtensions()) {
      // Web demosunda betik eklentileri çalıştırılmaz; kurulum reddedilir (yanlış güven vermemek için).
      return { ok: false, message: "Betik eklentileri yalnızca yerel BabelOS masaüstü kabuğunda çalışır. Web demosunda kural tabanlı eklentiler kullanılabilir." };
    }
    if (!consent) return { ok: false, message: "Betik eklentisi için açık izin gerekli." };
    const bridge = nativeExtensions()!;
    const res = await bridge.load(manifest).catch((e: unknown) => ({ ok: false, error: e instanceof Error ? e.message : String(e) }));
    if (!res.ok) return { ok: false, message: `Eklenti yüklenemedi: ${res.error ?? "bilinmeyen hata"}` };
    installed.desktopLoaded = true;
  }
  useExtensions.getState().install(installed);
  useOS.getState().addLog("ok", `eklenti kuruldu: ${manifest.name} (${manifest.kind})`);
  useOS.getState().notify(`${manifest.name} kuruldu`, manifest.kind === "script" ? "Yerel kabuğa yüklendi; yalnızca izin verilen sitelerde çalışır." : "Kural tabanlı eklenti etkin.", "🧩", "ok");
  return { ok: true, message: `${manifest.name} kuruldu.` };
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

export function installFromExtensionText(text: string, consent = false): Promise<{ result: ExtensionResult; installed: boolean }> {
  const result = parseExtension(text);
  if (!result.ok || !result.extension) return Promise.resolve({ result, installed: false });
  return installExtension(result.extension, consent).then((r) => ({ result, installed: r.ok }));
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
    void file.text().then((text) => {
      const parsed = parseExtension(text);
      if (!parsed.ok || !parsed.extension) {
        useOS.getState().notify("Eklenti kurulamadı", parsed.error?.message ?? "Geçersiz eklenti.", "🧩", "err");
        onDone?.(false);
        return;
      }
      // Script extensions require an explicit confirmation dialog at this point.
      if (parsed.extension.kind === "script") {
        const note = parsed.extension.permissionNote ?? "Bu eklenti sayfalara kod enjekte eder.";
        if (!window.confirm(`${parsed.extension.name}\n\n${note}\n\nBu eklentiyi kurmak istiyor musun?`)) {
          onDone?.(false);
          return;
        }
      }
      void installExtension(parsed.extension, true).then((r) => {
        if (!r.ok) useOS.getState().notify("Eklenti kurulamadı", r.message, "🧩", "err");
        onDone?.(r.ok);
      });
    });
  });
  input.click();
}
