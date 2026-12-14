/* ------------------------------------------------------------------ *
 *  BabelOS · Paket deposu (DOM köprüsü)
 *  Saf doğrulama appPackage.ts'te; burası tarayıcı ile konuşur:
 *  indirme, dosya seçimi, kurulum ve Fabrika'dan paketleme.
 * ------------------------------------------------------------------ */

import { useCustom } from "./custom";
import { serializeSignedPackage } from "./appPackage";
import { useOS } from "./store";
import { getNode, writeFile } from "./fs";
import { parseJsonObject, signDocument, type PublisherIdentity, type SignatureBlock, type Verification } from "./signing";
import { verifyWithTrust } from "./trust";
import { signerKeyIdFrom } from "./extensionPolicy";
import {
  createPackage,
  installedId,
  packageFileName,
  parsePackage,
  serializePackage,
  toCustomApp,
  validatePackage,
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
export function installPackage(app: AppPackage, verification?: Verification): { ok: boolean; id: string; message: string } {
  const custom = useCustom.getState();
  const id = installedId(app, (candidate) => custom.apps.some((a) => a.id === candidate));
  const os = useOS.getState();
  ensureDownloadDir();
  const diskPath = `/apps/${id}.html`;
  const diskSaved = os.writePath(diskPath, app.html);
  custom.install(toCustomApp(
    app,
    id,
    Date.now(),
    verification && (verification.status === "valid" || verification.status === "trusted") ? verification.status : undefined,
    verification?.signer,
    signerKeyIdFrom(verification ?? { status: "unsigned" }),
  ));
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

/** Fabrika çıktısını yayıncı kimliğiyle imzalar ve .bapp indirir. */
export async function signAndDownload(app: AppPackage, identity: PublisherIdentity): Promise<PackageResult> {
  const block = await signDocument({ ...app } as Record<string, unknown>, identity);
  const signed: AppPackage = { ...app, signature: block };
  // Re-validate so the signed file is still installable, and keep the signature intact on disk.
  const checked = validatePackage(signed);
  if (!checked.ok || !checked.app) return checked;
  ensureDownloadDir();
  const name = packageFileName(checked.app);
  const text = serializeSignedPackage(checked.app as AppPackage & { signature: SignatureBlock });
  const os = useOS.getState();
  os.writePath(`${DOWNLOAD_DIR}/${name}`, text);
  try {
    const blob = new Blob([text], { type: "application/json" });
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 4000);
  } catch { /* disk kopyası duruyor */ }
  os.addLog("ok", `imzalandı: ${name} (${identity.name})`);
  return checked;
}

/**
 * Kuruluma hazırlar: imzayı doğrular. Geçersiz imza kurulumu reddeder;
 * geçerli ama güvenilmeyen imza için kullanıcı onayı ister.
 */
export async function installFromTextSigned(text: string): Promise<{ result: PackageResult; installedId?: string; verification: Verification; rejected?: string }> {
  const result = parsePackage(text);
  const rawDocument = parseJsonObject(text);
  if (!result.ok || !result.app || !rawDocument) {
    useOS.getState().addLog("err", `paket reddedildi: ${result.error?.code ?? "json"}`);
    return { result, verification: { status: "unsigned" } };
  }
  let verification: Verification = { status: "unsigned" };
  try {
    // Verify exactly the signed bytes (raw JSON), never the normalized package.
    verification = await verifyWithTrust(rawDocument);
  } catch {
    verification = { status: "invalid", reason: "İmza doğrulanamadı." };
  }
  // A revoked key blocks installation even though the cryptographic signature is valid.
  if (verification.status === "revoked") {
    useOS.getState().addLog("err", `iptal edilmiş anahtar: ${result.app.name}`);
    notify("Paket reddedildi", `Yayıncı anahtarı iptal edilmiş (${verification.signer ?? "bilinmiyor"}). Kurulum yapılmadı.`, "err");
    return { result, verification, rejected: verification.reason };
  }
  if (verification.status === "invalid") {
    useOS.getState().addLog("err", `imza geçersiz: ${result.app.name}`);
    notify("Paket reddedildi", `İmza geçersiz: ${verification.reason ?? "içerik değiştirilmiş olabilir."}`, "err");
    return { result, verification, rejected: verification.reason };
  }
  if (verification.status === "valid") {
    const ok = window.confirm(`${result.app.name}\n\nYayıncı: ${verification.signer ?? "bilinmiyor"}\nAnahtar: ${verification.keyId?.slice(0, 16)}…\n\nBu yayıncı güvenilenler listesinde değil. Yine de kurulsun mu?`);
    if (!ok) return { result, verification, rejected: "Kullanıcı güvenilmeyen yayıncıyı reddetti." };
  }
  const installed = installPackage(result.app, verification);
  useOS.getState().addLog(verification.status === "unsigned" ? "warn" : "ok", `paket: ${verification.status} — ${result.app.name}`);
  return { result, installedId: installed.id, verification };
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
    void file.text().then(async (text) => {
      const { installedId } = await installFromTextSigned(text);
      if (!installedId) {
        const parsed = parsePackage(text);
        if (!parsed.ok) notify("Paket kurulamadı", parsed.error?.message ?? "Geçersiz paket.", "err");
      }
      onDone?.(installedId);
    });
  });
  input.click();
}

/** Diskteki /apps/*.bapp ya da başka bir yolda bulunan paketi kurar. */
export async function installFromDiskPath(path: string): Promise<{ result: PackageResult; installedId?: string; rejected?: string }> {
  const found = getNode(useOS.getState().fs, path);
  if (!found || found.type !== "file") {
    return { result: { ok: false, error: { code: "json", message: "Dosya sanal diskte bulunamadı." } } };
  }
  // Same signature gate as the file picker: never bypass verification.
  return installFromTextSigned(found.content ?? "");
}

export { writeFile };
