/* ------------------------------------------------------------------ *
 *  BabelOS · Evrensel çalıştırıcı (algılama + kurulum planı)
 *  Saf modül: DOM/store/i18n import etmez — node testleriyle doğrulanır.
 *  Sihirli bayt önceliklidir; uzantı yalnız belirsizliği çözer
 *  (zip alt tipleri, AppImage, .bapp, macOS uzantı yedeği).
 *  Dürüst sınır: burada yalnızca TESPİT ve PLAN üretilir; yabancı
 *  programın yürütülmesi CI kapsamında değildir (Wine/Waydroid/flatpak
 *  hedef sistemde kurulu olmalıdır).
 * ------------------------------------------------------------------ */

export type RuntimeFormat =
  | "bapp"
  | "pe"
  | "msi"
  | "apk"
  | "deb"
  | "rpm"
  | "elf"
  | "appimage"
  | "flatpakref"
  | "ipa"
  | "macho"
  | "zip"
  | "unknown";

export type RuntimeTarget = "native" | "wine" | "waydroid" | "convert" | "flatpak" | "linux" | "none";

export interface RuntimeDetection {
  format: RuntimeFormat;
  target: RuntimeTarget;
  supported: boolean;
  /** i18n anahtarı: runtime.fmt.<format> */
  labelKey: string;
  /** Desteklenmiyorsa i18n anahtarı: runtime.reason.<...> */
  reasonKey?: string;
}

export interface RuntimePlan {
  target: RuntimeTarget;
  /** Komut adımları (çevrilmez). */
  steps: string[];
}

const startsWith = (b: Uint8Array, sig: number[], off = 0): boolean =>
  b.length >= off + sig.length && sig.every((v, i) => b[off + i] === v);

/** İlk n baytı latin-1 metne çevirir (arama için). */
const ascii = (b: Uint8Array, from = 0, to = b.length): string => {
  const slice = b.subarray(from, Math.min(to, b.length));
  let out = "";
  for (let i = 0; i < slice.length; i++) out += String.fromCharCode(slice[i]);
  return out;
};

const detect = (
  format: RuntimeFormat,
  target: RuntimeTarget,
  supported: boolean,
  reasonKey?: string,
): RuntimeDetection => ({
  format,
  target,
  supported,
  labelKey: `runtime.fmt.${format}`,
  ...(reasonKey ? { reasonKey } : {}),
});

/** Dosyanın biçimini ve hedef çalıştırıcısını sihirli bayt + uzantı ile bulur. */
export function detectRuntime(file: { name: string; bytes: Uint8Array }): RuntimeDetection {
  const ext = (file.name.split(".").pop() ?? "").toLowerCase();
  const b = file.bytes;
  const head = ascii(b, 0, 8192);

  // 1) BabelOS paketi: uzantı ya da ilk baytlarda JSON işareti.
  if (ext === "bapp" || head.includes('"babelos.app"')) return detect("bapp", "native", true);

  // 2) Windows PE / MSI (OLE karma dosyası).
  // Identify Windows formats, but fail closed: babel-wine install/run is
  // intentionally disabled until the per-app sandbox passes security review.
  if (startsWith(b, [0x4d, 0x5a])) return detect("pe", "wine", false, "runtime.reason.wineDisabled");
  if (startsWith(b, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) return detect("msi", "wine", false, "runtime.reason.wineDisabled");

  // 3) Linux ELF (+ AppImage uzantısı).
  if (startsWith(b, [0x7f, 0x45, 0x4c, 0x46])) {
    return detect(ext === "appimage" ? "appimage" : "elf", "linux", true);
  }

  // 4) ar (deb) / rpm başlıkları.
  if (startsWith(b, [0x21, 0x3c, 0x61, 0x72, 0x63, 0x68, 0x3e, 0x0a])) {
    return ascii(b, 0, 512).includes("debian")
      ? detect("deb", "convert", true)
      : detect("unknown", "none", false, "runtime.reason.unknown");
  }
  if (startsWith(b, [0xed, 0xab, 0xee, 0xdb])) return detect("rpm", "convert", true);

  // 5) Mach-O (macOS) — dört uçucu düzen.
  if (
    startsWith(b, [0xfe, 0xed, 0xfa, 0xce]) ||
    startsWith(b, [0xfe, 0xed, 0xfa, 0xcf]) ||
    startsWith(b, [0xce, 0xfa, 0xed, 0xfe]) ||
    startsWith(b, [0xcf, 0xfa, 0xed, 0xfe])
  ) {
    return detect("macho", "none", false, "runtime.reason.apple");
  }

  // 6) ZIP: APK / IPA / bilinmeyen arşiv.
  if (startsWith(b, [0x50, 0x4b, 0x03, 0x04]) || startsWith(b, [0x50, 0x4b, 0x05, 0x06])) {
    if (ext === "apk" || head.includes("AndroidManifest.xml")) return detect("apk", "waydroid", true);
    if (ext === "ipa" || head.includes("Payload/")) return detect("ipa", "none", false, "runtime.reason.apple");
    return detect("zip", "none", false, "runtime.reason.archive");
  }

  // 7) flatpakref (metin).
  if (ascii(b, 0, 256).replace(/^\uFEFF/, "").trimStart().startsWith("[Flatpak Ref]")) {
    return detect("flatpakref", "flatpak", true);
  }

  // 8) macOS uzantı yedeği (dmg'nin başlık imzası yoktur).
  if (ext === "dmg" || ext === "pkg" || ext === "app") return detect("macho", "none", false, "runtime.reason.apple");

  return detect("unknown", "none", false, "runtime.reason.unknown");
}

/**
 * Desteklenen biçimler için hazır komut planı üretir.
 * native/none hedefleri için null döner (.bapp doğrudan kuruluma gider,
 * desteklenmeyen biçimde plan yoktur — dürüst ret UI'da gösterilir).
 */
export function planInstall(detection: RuntimeDetection, fileName: string): RuntimePlan | null {
  // Recognition is not execution authorization. In particular, never surface a
  // direct Wine command for EXE/MSI while the sandbox execution gate is closed.
  if (!detection.supported) return null;
  // Render for a POSIX shell only; JSON.stringify is not shell escaping and
  // leaves command substitution/metacharacters active. Plans are display-only,
  // but should remain safe if copied into a terminal.
  const q = "'" + fileName.split("'").join("'" + String.fromCharCode(92) + "''") + "'";
  switch (detection.target) {
    case "wine":
      return { target: "wine", steps: [detection.format === "msi" ? `wine msiexec /i ${q}` : `wine ${q}`] };
    case "waydroid":
      // Waydroid's CLI installs APKs through `app install`; BabelOS does not
      // execute this plan automatically (runtime availability must be checked).
      return { target: "waydroid", steps: [`waydroid app install ${q}`] };
    case "convert":
      // Conversion may create a package but does not install it. Avoid a
      // generated shell expansion or an implicit privileged system install.
      return { target: "convert", steps: [`debtap ${q}`] };
    case "flatpak":
      return { target: "flatpak", steps: [`flatpak install --user ${q}`] };
    case "linux":
      return { target: "linux", steps: [`chmod +x ${q}`, `./${q}`] };
    default:
      return null;
  }
}
