/* ------------------------------------------------------------------ *
 *  BabelOS · Paket deposu (DOM köprüsü)
 *  Saf doğrulama appPackage.ts'te; burası tarayıcı ile konuşur:
 *  indirme, dosya seçimi, kurulum ve Fabrika'dan paketleme.
 * ------------------------------------------------------------------ */

import { useCustom } from "./custom";
import { useOS } from "./store";
import { getNode, writeFile } from "./fs";
import {
  createPackage,
  installedId,
  packageFileName,
  parsePackage,
  serializePackage,
  toCustomApp,
  type AppPackage,
  type PackageResult,
} from "./appPackage";

const DOWNLOAD_DIR = "/home/babel/İndirilenler";

function notify(title: string, body: string, tone: "ok" | "warn" | "err" = "ok") {
  useOS.getState().notify(title, body, "📦", tone);
}

function ensureDownloadDir() {
  const os = useOS.getState();
  if (!os.fs.children?.["home"]?.children?.["babel"]?.children?.["İndirilenler"]) {
    os.makeDir(DOWNLOAD_DIR);
  }
}

/** İndirilenler klasörüne .bapp yazar ve tarayıcı indirmesi başlatır. */
export function downloadPackage(app: AppPackage): boolean {
  const os = useOS.getState();
  ensureDownloadDir();
  const name = packageFileName(app);
  const ok = os.writePath(`${DOWNLOAD_DIR}/${name}`, serializePackage(app));
  os.addLog("ok", `paket hazır: ${name}`);
  try {
    const blob = new Blob([serializePackage(app)], { type: "application/json" });
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 4000);
  } catch {
    /* sanal disk kopyası yine de duruyor */
  }
  if (!ok) notify("Paket disk belleğine yazılamadı", `${name} yine de indirildi.`, "warn");
  return ok;
}

/** Fabrika çıktısını .bapp olarak paketler (kurulum değil, yalnızca dosya üretir). */
export function packageForgeApp(input: { id: string; name: string; icon: string; html: string; desc?: string; provider?: string }): PackageResult {
  const result = createPackage({ ...input, shortcut: true, provider: input.provider ?? "BabelOS Fabrikası" });
  if (result.ok && result.app) downloadPackage(result.app);
  return result;
}

/** Doğrulanmış paketi kurar: diske yazar, uygulama listesine ekler, kısayol bırakır. */
export function installPackage(app: AppPackage): { ok: boolean; id: string; message: string } {
  const custom = useCustom.getState();
  const id = installedId(app, (candidate) => custom.apps.some((a) => a.id === candidate));
  const os = useOS.getState();
  ensureDownloadDir();
  const diskPath = `/apps/${id}.html`;
  const diskSaved = os.writePath(diskPath, app.html);
  custom.install(toCustomApp(app, id, Date.now()));
  os.addLog("ok", `kuruldu: ${app.name} → ${diskPath}${app.shortcut ? " (masaüstü kısayolu)" : ""}`);
  notify(
    `${app.name} kuruldu`,
    app.shortcut ? "Masaüstüne kısayol bırakıldı. Simgeye çift tıklayarak aç." : "Uygulama menüsünden açabilirsin.",
    "ok",
  );
  return { ok: true, id, message: diskSaved ? `Kuruldu: ${diskPath}` : `Kuruldu (diske yazılamadı, oturum belleğinde).` };
}

/** Kurulu .bapp uygulamasını kaldırır. */
export function uninstallPackage(id: string): void {
  const custom = useCustom.getState();
  const app = custom.apps.find((a) => a.id === id);
  custom.uninstall(id);
  const disk = `/apps/${id}.html`;
  if (useOS.getState().fs && disk) useOS.getState().deletePath(disk);
  useOS.getState().addLog("warn", `kaldırıldı: ${app?.name ?? id}`);
}

/** Dosya seçicide seçilen .bapp metnini kurar. */
export function installFromText(text: string): { result: PackageResult; installedId?: string } {
  const result = parsePackage(text);
  if (!result.ok || !result.app) {
    useOS.getState().addLog("err", `paket reddedildi: ${result.error?.code}`);
    return { result };
  }
  const installed = installPackage(result.app);
  return { result, installedId: installed.id };
}

/** Gizli <input type="file"> ile .bapp seçtirir. */
export function pickPackageFile(onDone?: (installedId?: string) => void): void {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".bapp,application/json";
  input.addEventListener("change", () => {
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024) {
      notify("Paket çok büyük", "En fazla 1 MB boyutunda .bapp seç.", "err");
      onDone?.();
      return;
    }
    void file.text().then((text) => {
      const { installedId } = installFromText(text);
      if (!installedId) notify("Paket kurulamadı", parsePackageDetail(text), "err");
      onDone?.(installedId);
    });
  });
  input.click();
}

function parsePackageDetail(text: string): string {
  const r = parsePackage(text);
  return r.error?.message ?? "Bilinmeyen paket hatası.";
}

/** Diskteki /apps/*.bapp ya da başka bir yolda bulunan paketi kurar. */
export function installFromDiskPath(path: string): { result: PackageResult; installedId?: string } {
  const found = getNode(useOS.getState().fs, path);
  if (!found || found.type !== "file") {
    return { result: { ok: false, error: { code: "json", message: "Dosya sanal diskte bulunamadı." } } };
  }
  return installFromText(found.content ?? "");
}

export { writeFile };
