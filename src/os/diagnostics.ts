/* ------------------------------------------------------------------ *
 *  BabelOS · Sistem tanılama (AI destekli sorun giderme)
 *
 *  İki katmanlı, salt-okunur ölçüm:
 *   - Yerel (tarayıcı/kabuk): sürüm, tarayıcı, ağ durumu, depolama,
 *     ekran — hiçbiri gizli bilgi içermez.
 *   - babeld (ISO/Electron): /api/diagnostics — systemd başarısız
 *     birimleri, servis durumları, disk/bellek, son hata günlüğü,
 *     Ollama modelleri. Anahtarlar ve belirteçler asla içermez.
 *
 *  Toplanan veri yapay zekaya bağlam olarak verilir; yapay zeka
 *  komut çalıştıramaz, yalnız adım adım çözüm önerir.
 * ------------------------------------------------------------------ */

import pkg from "../../package.json";
import { apiBase, babeldFetch } from "./babeld";

export interface LocalDiagnostics {
  generatedAt: string;
  appVersion: string;
  userAgent: string;
  platform: string;
  language: string;
  online: boolean;
  timeZone: string;
  viewport: { width: number; height: number; devicePixelRatio: number } | null;
  storage: { usageBytes: number | null; quotaBytes: number | null } | null;
  jsHeapMb: number | null;
}

export interface BabeldDiagnostics {
  runtime?: string;
  version?: string;
  generatedAt?: string;
  summary?: string[];
  failedUnits?: string[];
  services?: Record<string, string>;
  [key: string]: unknown;
}

export interface RemoteDiagnostics {
  available: boolean;
  data: BabeldDiagnostics | null;
  error: string | null;
}

export interface AllDiagnostics {
  local: LocalDiagnostics;
  remote: RemoteDiagnostics;
}

const APP_VERSION = (pkg as { version: string }).version;
const CONTEXT_LIMIT = 14000;

function mb(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes)) return "?";
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Tarayıcı/kabuk anlık görüntüsü. Hiçbir alan gizli bilgi taşımaz. */
export async function collectLocalDiagnostics(): Promise<LocalDiagnostics> {
  const nav = typeof navigator !== "undefined" ? navigator : undefined;
  const win = typeof window !== "undefined" ? window : undefined;

  let storage: LocalDiagnostics["storage"] = null;
  try {
    const est = await nav?.storage?.estimate?.();
    if (est) storage = { usageBytes: est.usage ?? null, quotaBytes: est.quota ?? null };
  } catch {
    storage = null;
  }

  let jsHeapMb: number | null = null;
  try {
    const mem = (typeof performance !== "undefined"
      ? (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
      : undefined);
    if (mem) jsHeapMb = Math.round((mem.usedJSHeapSize / 1024 / 1024) * 10) / 10;
  } catch {
    jsHeapMb = null;
  }

  let timeZone = "";
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  } catch {
    timeZone = "";
  }

  return {
    generatedAt: new Date().toISOString(),
    appVersion: APP_VERSION,
    userAgent: (nav?.userAgent ?? "").slice(0, 200),
    platform: nav?.platform ?? "",
    language: nav?.language ?? "",
    online: nav?.onLine ?? true,
    timeZone,
    viewport: win
      ? { width: win.innerWidth, height: win.innerHeight, devicePixelRatio: win.devicePixelRatio || 1 }
      : null,
    storage,
    jsHeapMb,
  };
}

/** babeld tanılama ucunu dener; ulaşılamazsa dürüstçe {available:false} döner. */
export async function fetchBabeldDiagnostics(timeoutMs = 4000): Promise<RemoteDiagnostics> {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await babeldFetch(`${apiBase()}/diagnostics`, {
      signal: controller?.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as BabeldDiagnostics;
    if (!data || typeof data !== "object") throw new Error("geçersiz yanıt");
    return { available: true, data, error: null };
  } catch (e) {
    return { available: false, data: null, error: e instanceof Error ? e.message : String(e) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function collectDiagnostics(): Promise<AllDiagnostics> {
  const local = await collectLocalDiagnostics();
  const remote = await fetchBabeldDiagnostics();
  return { local, remote };
}

export function summarizeLocalDiagnostics(d: LocalDiagnostics): string[] {
  const lines = [
    `Uygulama sürümü: ${d.appVersion}`,
    `Tarayıcı: ${d.userAgent || "?"}`,
    `Platform: ${d.platform || "?"} · Dil: ${d.language || "?"} · Zaman dilimi: ${d.timeZone || "?"}`,
    `Ağ durumu (tarayıcı): ${d.online ? "çevrimiçi" : "çevrimdışı"}`,
  ];
  if (d.viewport) {
    lines.push(`Ekran: ${d.viewport.width}×${d.viewport.height} @${d.viewport.devicePixelRatio}x`);
  }
  if (d.storage) {
    lines.push(`Depolama (tarayıcı): ${mb(d.storage.usageBytes)} / ${mb(d.storage.quotaBytes)}`);
  }
  if (d.jsHeapMb != null) lines.push(`JS bellek kullanımı: ${d.jsHeapMb} MB`);
  return lines;
}

/** Uçbirimde/raporda gösterilecek birleşik özet satırları. */
export function formatDiagnosticsSummary(local: LocalDiagnostics, remote: RemoteDiagnostics): string[] {
  const lines = summarizeLocalDiagnostics(local);
  if (remote.available && remote.data?.summary?.length) {
    for (const line of remote.data.summary) lines.push(`babeld: ${line}`);
  } else {
    lines.push(`babeld tanılama ucu: erişilemedi (${remote.error ?? "yanıt yok"})`);
  }
  return lines;
}

/** Yapay zekaya verilecek bağlam metni (sınırlı, sır içermeyen). */
export function buildDiagnosticContext(local: LocalDiagnostics, remote: RemoteDiagnostics): string {
  const payload = {
    local,
    babeld: remote.available ? remote.data : { available: false, error: remote.error },
  };
  let text = JSON.stringify(payload, null, 1);
  if (text.length > CONTEXT_LIMIT) {
    text = text.slice(0, CONTEXT_LIMIT) + "\n…[tanılama verisi kısaltıldı]";
  }
  return text;
}

/** Tanılama bağlamını içeren, sistem yöneticisi üslubunda istem. */
export function buildDiagnosticPrompt(question: string, local: LocalDiagnostics, remote: RemoteDiagnostics): string {
  return [
    "Aşağıda BabelOS sisteminden salt-okunur ölçümlerle toplanmış tanılama verisi var. Veriyi incele; soruna en olası nedenleri sırala.",
    "Yanıtı Türkçe ver: önce kısa sorun özeti, sonra adım adım çözüm. Komutları ayrı kod bloklarında yaz.",
    "Komutları kendin çalıştırdığını iddia etme; sen hiçbir komutu çalıştıramazsın, kullanıcı onaylayıp kendi terminalinde çalıştırır. Yıkıcı ya da tehlikeli her adımda uyar ve geri alma yolunu söyle.",
    "Veride olmayan bilgiyi uydurma; gerekirse hangi komutla görülebileceğini söyle.",
    "",
    buildDiagnosticContext(local, remote),
    "",
    `Kullanıcı sorusu: ${question}`,
  ].join("\n");
}
