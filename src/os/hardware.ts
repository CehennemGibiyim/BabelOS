/* ------------------------------------------------------------------ *
 *  BabelOS · Donanım envanteri (Aygıt Yöneticisi kaynağı)
 *
 *  İki kaynak, ikisi de salt-okunur:
 *   - Tarayıcı/kabuk: WebGL grafik işlemcisi, medya aygıtları, oyun
 *     kumandaları, Bluetooth/USB/seri/HID (izin verilmişse), bağlantı.
 *   - babeld (ISO/Electron): /api/runtime/hardware — lspci, lsusb,
 *     lsblk, ip, ses ve Bluetooth'un sabit komutlarla envanteri.
 *  Hiçbir aygıt durumu değiştirilmez; yalnız listelenir.
 * ------------------------------------------------------------------ */

import { apiBase, babeldFetch } from "./babeld";

export type HardwareSectionId =
  | "system"
  | "pci"
  | "usb"
  | "block"
  | "network"
  | "audio"
  | "bluetooth"
  | "input"
  | "media"
  | "gamepad"
  | "connection";

export interface HardwareItem {
  name: string;
  detail?: string;
  /** Yalnız blok aygıtlarında: bağlama/ayırma işlemleri için yapılandırılmış alanlar. */
  devicePath?: string;
  deviceType?: string;
  mountpoints?: string[];
}

export interface HardwareSection {
  id: HardwareSectionId;
  source: "babeld" | "browser";
  available: boolean;
  items: HardwareItem[];
}

export interface HardwareReport {
  generatedAt: string;
  fromBabeld: boolean;
  sections: HardwareSection[];
  total: number;
}

type AnyRecord = Record<string, unknown>;

function asRecord(v: unknown): AnyRecord | null {
  return v && typeof v === "object" ? (v as AnyRecord) : null;
}

function str(v: unknown): string {
  if (typeof v === "string") return v;
  if (v == null) return "";
  return String(v);
}

function fmtBytes(n: number): string {
  if (!Number.isFinite(n) || n < 0) return String(n);
  const units = ["B", "KB", "MB", "GB", "TB"];
  let v = n;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v.toFixed(i ? 1 : 0)} ${units[i]}`;
}

function sizeText(v: unknown): string {
  if (typeof v === "number" && Number.isFinite(v)) return fmtBytes(v);
  return str(v);
}

/** babeld /api/runtime/hardware yanıtını bölümlere çevirir (saf dönüşüm). */
export function normalizeBabeldHardware(data: unknown): HardwareSection[] {
  const root = asRecord(data);
  const secs = asRecord(root?.sections);
  if (!secs) return [];

  const itemsOf = (id: string): AnyRecord[] => {
    const raw = asRecord(secs[id])?.items;
    return Array.isArray(raw) ? raw.map(asRecord).filter((r): r is AnyRecord => r != null) : [];
  };
  const availableOf = (id: string) => asRecord(secs[id])?.available === true;
  const joinDetail = (...parts: string[]) => parts.filter(Boolean).join(" · ") || undefined;

  const mapItem = (id: HardwareSectionId, it: AnyRecord): HardwareItem => {
    switch (id) {
      case "pci":
        return { name: str(it.name) || str(it.address) || "PCI aygıtı", detail: joinDetail(str(it.class), str(it.address)) };
      case "usb":
        return {
          name: str(it.name) || "USB aygıtı",
          detail: joinDetail(it.id ? `ID ${str(it.id)}` : "", str(it.bus) ? `Bus ${str(it.bus)} · Device ${str(it.device)}` : ""),
        };
      case "block": {
        const mounts = Array.isArray(it.mountpoints) ? it.mountpoints.map(str).filter(Boolean) : [];
        return {
          name: str(it.model) || str(it.path) || "Depolama aygıtı",
          detail: joinDetail(str(it.path), str(it.type), sizeText(it.size), mounts.join(", ")),
          devicePath: str(it.path) || undefined,
          deviceType: str(it.type) || undefined,
          mountpoints: mounts,
        };
      }
      case "network":
        return { name: str(it.name) || "Ağ aygıtı", detail: joinDetail(str(it.state), str(it.mac)) };
      case "audio":
        return { name: str(it.name) || "Ses aygıtı", detail: str(it.kind) || undefined };
      case "bluetooth":
        return { name: str(it.name) || str(it.address) || "Bluetooth denetleyicisi", detail: joinDetail(str(it.address), str(it.powered) ? `Powered: ${str(it.powered)}` : "") };
      case "input":
        return { name: str(it.name) || "Girdi aygıtı" };
      default:
        return { name: str(it.name) || id };
    }
  };

  const order: HardwareSectionId[] = ["pci", "usb", "block", "network", "audio", "bluetooth", "input"];
  return order
    .filter((id) => id in secs)
    .map((id) => ({ id, source: "babeld" as const, available: availableOf(id), items: itemsOf(id).map((it) => mapItem(id, it)) }));
}

/**
 * Blok aygıtında bağla/ayır düğmesi gösterilmeli mi?
 * babeld `operate_block_device` kurallarının istemci yansıması:
 * yalnız doğrudan bölüm aygıtı; ayırma yalnız çıkarılabilir medya
 * bağlama noktalarında (/run/media, /media) — sistem bölümleri yok.
 */
export function blockDeviceAction(item: HardwareItem): "mount" | "unmount" | null {
  if (!item.devicePath || item.deviceType !== "part") return null;
  if (!/^\/dev\/(sd[a-z]+[0-9]+|nvme[0-9]+n[0-9]+p[0-9]+|mmcblk[0-9]+p[0-9]+|vd[a-z]+[0-9]+)$/.test(item.devicePath)) {
    return null;
  }
  const mounts = item.mountpoints ?? [];
  if (mounts.length === 0) return "mount";
  return mounts.every((m) => m.startsWith("/run/media/") || m.startsWith("/media/")) ? "unmount" : null;
}

type NavExt = Navigator & {
  deviceMemory?: number;
  maxTouchPoints?: number;
  bluetooth?: { getAvailability?: () => Promise<boolean> };
  usb?: { getDevices?: () => Promise<Array<{ vendorId?: number; productId?: number }>> };
  serial?: { getPorts?: () => Promise<unknown[]> };
  hid?: { getDevices?: () => Promise<Array<{ productName?: string; vendorId?: number; productId?: number }>> };
  connection?: { effectiveType?: string; downlink?: number; rtt?: number };
  getGamepads?: () => Array<{ id: string } | null>;
};

function gpuRenderer(): string {
  try {
    if (typeof document === "undefined") return "";
    const canvas = document.createElement("canvas");
    const gl = (canvas.getContext("webgl2") ?? canvas.getContext("webgl")) as WebGLRenderingContext | null;
    const ext = gl?.getExtension("WEBGL_debug_renderer_info");
    return ext && gl ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "";
  } catch {
    return "";
  }
}

function hexId(v: number | undefined): string {
  return typeof v === "number" ? v.toString(16).padStart(4, "0") : "????";
}

/** Tarayıcıdan okunabilen gerçek aygıtlar (desteklenmeyenler atlanır). */
export async function collectBrowserHardware(): Promise<HardwareSection[]> {
  const sections: HardwareSection[] = [];
  const nav = (typeof navigator !== "undefined" ? navigator : undefined) as NavExt | undefined;
  const browserSection = (id: HardwareSectionId, items: HardwareItem[]): HardwareSection => ({
    id,
    source: "browser",
    available: true,
    items,
  });

  // Sistem özeti
  const system: HardwareItem[] = [];
  if (nav?.hardwareConcurrency) system.push({ name: "İşlemci", detail: `${nav.hardwareConcurrency} çekirdek` });
  if (nav?.deviceMemory) system.push({ name: "Bellek", detail: `~${nav.deviceMemory} GB` });
  const gpu = gpuRenderer();
  if (gpu) system.push({ name: "Grafik işlemcisi", detail: gpu });
  if (typeof screen !== "undefined" && screen.width > 0) {
    system.push({ name: "Ekran", detail: `${screen.width}×${screen.height}` });
  }
  if (nav?.maxTouchPoints) system.push({ name: "Dokunmatik nokta", detail: String(nav.maxTouchPoints) });
  if (nav) system.push({ name: "Ağ durumu (tarayıcı)", detail: nav.onLine ? "çevrimiçi" : "çevrimdışı" });
  if (system.length) sections.push(browserSection("system", system));

  // Kamera / mikrofon / hoparlör
  try {
    const devs = (await nav?.mediaDevices?.enumerateDevices?.()) ?? [];
    if (devs.length) {
      const labels: Record<string, string> = { audioinput: "Mikrofon", audiooutput: "Hoparlör / kulaklık", videoinput: "Kamera" };
      sections.push(browserSection("media", devs.map((d) => ({
        name: d.label ? `${labels[d.kind] ?? d.kind} — ${d.label}` : (labels[d.kind] ?? d.kind),
        detail: d.kind,
      }))));
    }
  } catch {
    /* medya aygıtları okunamadı */
  }

  // Oyun kumandaları
  try {
    const pads = (nav?.getGamepads?.() ?? []).filter((p): p is Gamepad => p != null);
    if (pads.length) sections.push(browserSection("gamepad", pads.map((p) => ({ name: p.id, detail: "oyun kumandası" }))));
  } catch {
    /* kumanda okunamadı */
  }

  // Bluetooth kullanılabilirliği
  try {
    const avail = await nav?.bluetooth?.getAvailability?.();
    if (typeof avail === "boolean") {
      sections.push(browserSection("bluetooth", [{ name: "Bluetooth donanımı", detail: avail ? "kullanılabilir" : "kullanılamıyor" }]));
    }
  } catch {
    /* bluetooth sorgulanamadı */
  }

  // İzin verilmiş USB / HID / seri (izin yoksa liste boş olur, uydurulmaz)
  try {
    const usb = (await nav?.usb?.getDevices?.()) ?? [];
    if (usb.length) {
      sections.push(browserSection("usb", usb.map((d) => ({
        name: "USB aygıtı",
        detail: `ID ${hexId(d.vendorId)}:${hexId(d.productId)}`,
      }))));
    }
  } catch {
    /* usb okunamadı */
  }
  try {
    const hid = (await nav?.hid?.getDevices?.()) ?? [];
    if (hid.length) {
      sections.push(browserSection("input", hid.map((d) => ({
        name: d.productName || "HID aygıtı",
        detail: `ID ${hexId(d.vendorId)}:${hexId(d.productId)}`,
      }))));
    }
  } catch {
    /* hid okunamadı */
  }
  try {
    const ports = (await nav?.serial?.getPorts?.()) ?? [];
    if (ports.length) {
      sections.push(browserSection("connection", [{ name: "Seri portlar", detail: `${ports.length} izinli port` }]));
    }
  } catch {
    /* seri port okunamadı */
  }

  // Bağlantı bilgisi
  const conn = nav?.connection;
  if (conn) {
    const items: HardwareItem[] = [];
    if (conn.effectiveType) items.push({ name: "Bağlantı türü", detail: conn.effectiveType });
    if (typeof conn.downlink === "number") items.push({ name: "Tahmini hız", detail: `${conn.downlink} Mbps` });
    if (items.length) sections.push(browserSection("connection", items));
  }

  return sections;
}

/** babeld donanım envanterini dener; ulaşılamazsa boş döner. */
export async function fetchBabeldHardware(timeoutMs = 6000): Promise<{ available: boolean; sections: HardwareSection[]; error: string | null }> {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await babeldFetch(`${apiBase()}/runtime/hardware`, {
      signal: controller?.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as unknown;
    return { available: true, sections: normalizeBabeldHardware(data), error: null };
  } catch (e) {
    return { available: false, sections: [], error: e instanceof Error ? e.message : String(e) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Birleşik rapor: babeld envanteri (varsa) + tarayıcı aygıtları. */
export async function collectHardwareReport(timeoutMs = 6000): Promise<HardwareReport> {
  const browser = await collectBrowserHardware();
  const remote = await fetchBabeldHardware(timeoutMs);
  const sections = remote.available ? [...remote.sections, ...browser] : browser;
  return {
    generatedAt: new Date().toISOString(),
    fromBabeld: remote.available,
    sections,
    total: sections.reduce((sum, s) => sum + s.items.length, 0),
  };
}
