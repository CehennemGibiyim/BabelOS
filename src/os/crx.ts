/* Chrome Web Store CRX indirme zinciri — "indir → dönüştür → kur".
 *
 * Uç nokta `/babelapi/crx-fetch?id=…` sunucu tarafında indirir (vite dev/
 * preview middleware + ISO babeld). SSRF yok: URL istemciden değil, sabit
 * `clients2.google.com` şablonundan kurulur; kimlik `[a-p]{32}` ile sınırlı.
 * GitHub Pages statik olduğunda uç nokta yok → dürüst hata.
 *
 * Dönüşüm: CrX2/CrX3 → gömülü ZIP → `manifest.json` → `.bext`. BabelOS'ta
 * karşılığı olmayan alanlar (arka plan, popup, DNR, izin listesi) atlanır ve
 * nota yazılır. CSS içerikleri "kural" (rules) moduna; yalnız betik varsa
 * "betik" (script) moduna çevrilir — betik modu web demosunda kurulmaz
 * (dürüst sınır, extensions.ts installExtension).
 */

import JSZip from "jszip";
import {
  EXTENSION_FORMAT,
  EXTENSION_VERSION,
  validateExtension,
  type ContentRule,
  type UrlFilter,
} from "./extensionPackage";

/** Chrome uzantı kimlikleri: 32 karakter, yalnız a–p (RFC 5280 benzeri alfabe). */
export const CRX_ID_RE = /^[a-p]{32}$/;
/** İndirme boyut tavanı — CRX'ler normalde birkaç MB'dir. */
export const CRX_MAX_BYTES = 16 * 1024 * 1024;
/** Kural başına CSS tavanı (.bext CSS_MAX) ve kural sayısı sınırı (12). */
const RULE_CSS_MAX = 32 * 1024;
const RULES_MAX = 12;
const SCRIPT_MAX = 64 * 1024;
const MATCHES_MAX = 20;

/**
 * API üs adresi.
 * - HTTP(S) kaynak (vite dev/preview, Pages): aynı köken `/babelapi/…`.
 * - ISO: web kabuğu `file://` ile açılır → babeld mutlak adresle konuşur
 *   (babeld tüm yanıtlara `Access-Control-Allow-Origin: *` yazar).
 */
export function apiBase(): string {
  if (typeof location !== "undefined" && location.protocol === "file:") return "http://127.0.0.1:1777/api";
  return "/babelapi";
}

export function crxFetchUrl(id: string): string {
  return `${apiBase()}/crx-fetch?id=${encodeURIComponent(id)}`;
}

/** CRX'i sunucudan indirir. Uç nokta yoksa (statik Pages) dürüst hata fırlatır. */
export async function fetchCrx(id: string): Promise<ArrayBuffer> {
  if (!CRX_ID_RE.test(id)) throw new Error("Geçersiz uzantı kimliği (32 karakter, a–p).");
  let res: Response;
  try {
    res = await fetch(crxFetchUrl(id), { headers: { accept: "application/octet-stream" } });
  } catch {
    throw new Error("İndirme uç noktası yok (yalnızca dev/preview/ISO) veya ağ hatası.");
  }
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) detail = body.error;
    } catch { /* ikili hata gövdesi */ }
    throw new Error(`CRX indirilemedi: ${detail}`);
  }
  const buf = await res.arrayBuffer();
  if (buf.byteLength > CRX_MAX_BYTES) throw new Error("CRX boyut sınırını aşıyor.");
  if (buf.byteLength < 16) throw new Error("CRX boş veya bozuk.");
  return buf;
}

/**
 * CrX2/CrX3 başlığını atlayıp gömülü ZIP'e giden byte offset'ini döner.
 * CrX2: magic(4) version(4) pubkeyLen(4) sigLen(4) pubkey sig → ZIP
 * CrX3: magic(4) version(4) headerLen(4) header → ZIP
 */
export function crxZipOffset(bytes: Uint8Array): number {
  if (bytes.byteLength < 16) throw new Error("CRX çok kısa.");
  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (magic === "CrX2") {
    const off = 16 + view.getUint32(8, true) + view.getUint32(12, true);
    if (off >= bytes.byteLength) throw new Error("CRX2 başlığı tutarsız.");
    return off;
  }
  if (magic === "CrX3") {
    const off = 12 + view.getUint32(8, true);
    if (off >= bytes.byteLength) throw new Error("CRX3 başlığı tutarsız.");
    return off;
  }
  throw new Error("Bilinmeyen CRX biçimi (CrX2/CrX3 bekleniyor).");
}

/** Chrome eşleşme kalıbı → BabelOS adres filtresi. Çözümlenemezse null. */
export function matchToFilter(pattern: string): UrlFilter | null {
  const p = pattern.trim();
  if (p === "<all_urls>" || p === "*://*/*" || p === "*") return { type: "contains", value: "http" };
  const rest = p.replace(/^(?:\*|https?):\/\//, "");
  const authority = rest.replace(/\/.*$/, "").replace(/:\d+$/, "").toLowerCase();
  if (!authority || authority === "*") return { type: "contains", value: "http" };
  const type = authority.startsWith("*.") ? "domain" : "host";
  const value = authority.replace(/^\*\./, "");
  // normalizeHost aynı kuralı uygular: nokta içermeyen tek etiket reddedilir.
  if (!value.includes(".") || !/^[a-z0-9][a-z0-9.-]*$/.test(value)) return null;
  return { type, value };
}

/** Chrome sürümü (4 bölüm dahil) → .bext packageVersion (X.Y.Z). */
function normalizePackageVersion(v: string): string | undefined {
  const parts = v.split(".");
  if (!parts.length || parts.length > 4) return undefined;
  const head = parts.slice(0, 3);
  if (!head.every((p) => /^\d{1,4}$/.test(p))) return undefined;
  return head.join(".");
}

function takeChunk(text: string, max: number): [string, string] {
  if (text.length <= max) return [text, ""];
  const cut = text.lastIndexOf("\n", max);
  const at = cut > 0 ? cut : max;
  return [text.slice(0, at), text.slice(at).replace(/^\n/, "")];
}

interface ChromeContentScript {
  matches?: unknown;
  css?: unknown;
  js?: unknown;
}

interface ChromeManifest {
  name?: unknown;
  description?: unknown;
  version?: unknown;
  content_scripts?: unknown;
  background?: unknown;
  declarativeNetRequest?: unknown;
  action?: unknown;
  browser_action?: unknown;
  permissions?: unknown;
  host_permissions?: unknown;
}

export interface CrxConversion {
  /** `.bext` JSON metni — `installFromExtensionText`e hazır. */
  text: string;
  /** Dönüşüm notları: eşlenenler ve atlananlar (veri katmanı, TR). */
  notes: string[];
}

/**
 * CRX baytlarını .bext JSON'una çevirir.
 * Kural modu (CSS) web demosunda + ISO webview'unda çalışır; betik modu
 * yalnız yerel kabukta kurulur. Karşılığı olmayan alanlar nota yazılır.
 */
export async function crxToBext(data: ArrayBuffer, extId: string): Promise<CrxConversion> {
  if (!CRX_ID_RE.test(extId)) throw new Error("Geçersiz uzantı kimliği (32 karakter, a–p).");
  const bytes = new Uint8Array(data);
  const zipStart = crxZipOffset(bytes);
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(bytes.subarray(zipStart));
  } catch {
    throw new Error("CRX gövdesi ZIP olarak açılamadı.");
  }
  const manifestEntry = zip.file("manifest.json");
  if (!manifestEntry) throw new Error("CRX içinde manifest.json yok.");
  let cm: ChromeManifest;
  try {
    cm = JSON.parse(await manifestEntry.async("string")) as ChromeManifest;
  } catch {
    throw new Error("manifest.json geçersiz JSON.");
  }

  const notes: string[] = [];
  const dropped: string[] = [];
  if (cm.background) dropped.push("arka plan (background)");
  if (cm.declarativeNetRequest) dropped.push("declarativeNetRequest kuralları");
  if (cm.action || cm.browser_action) dropped.push("araç çubuğu düğmesi");
  if (Array.isArray(cm.permissions) && cm.permissions.length) dropped.push("izin listesi");
  if (Array.isArray(cm.host_permissions) && cm.host_permissions.length) dropped.push("host izinleri");

  const name = (typeof cm.name === "string" ? cm.name.trim() : "").slice(0, 48) || "Chrome uzantısı";
  const desc = (typeof cm.description === "string" ? cm.description.trim() : "").slice(0, 160);
  const packageVersion = normalizePackageVersion(typeof cm.version === "string" ? cm.version : "");
  const scripts: ChromeContentScript[] = Array.isArray(cm.content_scripts)
    ? (cm.content_scripts as ChromeContentScript[])
    : [];

  // --- CSS → kural (rules) modu ---
  const rules: ContentRule[] = [];
  let ruleIndex = 0;
  let cssBytes = 0;
  let matchedScripts = 0;
  for (const cs of scripts) {
    if (ruleIndex >= RULES_MAX) break;
    const cssList = Array.isArray(cs.css) ? cs.css.filter((c): c is string => typeof c === "string") : [];
    const css = cssList.join("\n").trim();
    if (!css) continue;
    const filters: UrlFilter[] = [];
    const matches = Array.isArray(cs.matches) ? cs.matches : [];
    for (const m of matches) {
      if (typeof m !== "string") continue;
      const f = matchToFilter(m);
      if (f && !filters.some((x) => x.type === f.type && x.value === f.value)) filters.push(f);
    }
    if (!filters.length) {
      notes.push("eşleşmeyi çözümlenemeyen içerik betiği atlandı");
      continue;
    }
    matchedScripts += 1;
    let rest = css;
    while (rest.length && ruleIndex < RULES_MAX) {
      const [chunk, tail] = takeChunk(rest, RULE_CSS_MAX);
      rest = tail;
      cssBytes += chunk.length;
      rules.push({
        id: `cws-${ruleIndex}`,
        label: (rules.length === 0 ? name : `${name} #${rules.length + 1}`).slice(0, 80),
        urls: filters.slice(0, 20),
        css: chunk,
      });
      ruleIndex += 1;
      if (cssBytes > RULES_MAX * RULE_CSS_MAX) break;
    }
    if (rest.length) break;
  }

  // --- Yalnız betik varsa → script modu ---
  const jsAll = scripts.flatMap((cs) => (Array.isArray(cs.js) ? cs.js.filter((j): j is string => typeof j === "string") : []));
  let kind: "rules" | "script";
  let rulesField: ContentRule[] | undefined;
  let script: string | undefined;
  let matches: string[] | undefined;
  let permissionNote: string | undefined;

  if (rules.length) {
    kind = "rules";
    rulesField = rules;
    if (jsAll.length) notes.push("içerik betikleri (.js) atlandı — kural (CSS) modu seçildi");
    notes.push(`${rules.length} CSS kuralı eşlendi (${matchedScripts} içerik betiği)`);
  } else if (jsAll.length) {
    kind = "script";
    script = jsAll.join("\n;\n");
    if (script.length > SCRIPT_MAX) throw new Error(`Betik çok büyük (${Math.ceil(script.length / 1024)} KB > 64 KB).`);
    const hostMatches: string[] = [];
    for (const cs of scripts) {
      const ms = Array.isArray(cs.matches) ? cs.matches : [];
      for (const m of ms) {
        if (typeof m !== "string") continue;
        const f = matchToFilter(m);
        if (!f || f.type === "contains") {
          throw new Error("Bu uzantının betiği tüm sitelerde çalışır; BabelOS adres sınırı nedeniyle kurulamıyor.");
        }
        if (!hostMatches.includes(f.value) && hostMatches.length < MATCHES_MAX) hostMatches.push(f.value);
      }
    }
    if (!hostMatches.length) throw new Error("Betik için geçerli adres kalıbı bulunamadı.");
    matches = hostMatches;
    permissionNote = `Chrome Web Store uzantısı — şu adreslerde çalışır: ${hostMatches.slice(0, 5).join(", ")}${hostMatches.length > 5 ? " …" : ""}`;
    notes.push("betik modu — web demosunda kurulmaz, yerel kabukta çalışır");
  } else {
    throw new Error("Uzantıda BabelOS'ta çalıştırılabilir içerik yok (CSS/betik bulunamadı).");
  }

  if (dropped.length) notes.push(`atlandı: ${dropped.join(", ")}`);

  const bext: Record<string, unknown> = {
    format: EXTENSION_FORMAT,
    version: EXTENSION_VERSION,
    id: extId,
    name,
    icon: "🧩",
    desc: desc || name,
    kind,
    provider: "Chrome Web Store",
    createdAt: Date.now(),
    ...(packageVersion ? { packageVersion } : {}),
    ...(kind === "rules" ? { rules: rulesField } : { script, matches, permissionNote }),
  };
  const text = JSON.stringify(bext, null, 2);
  const check = validateExtension(JSON.parse(text) as unknown);
  if (!check.ok) throw new Error(check.error?.message ?? "Dönüştürülen eklenti doğrulanamadı.");
  return { text, notes };
}
