import { BABELD_API, babeldFetch } from "./babeld";

export interface HostDrive {
  name: string;
  path: string;
  type: "disk" | "part";
  size: number | null;
  filesystem: string;
  label: string;
  model: string;
  mountpoints: string[];
  removable: boolean;
  readOnly: boolean;
  used: number | null;
  available: number | null;
}

export type DriveInventory = {
  source: "host" | "demo" | "unavailable";
  devices: HostDrive[];
  error?: string;
};

/** Explicitly synthetic fixtures for the GitHub Pages/web demo; never presented as hardware. */
const DEMO_DRIVES: HostDrive[] = [
  { name: "BABELOS-DEMO", path: "C:", type: "disk", size: 512_110_190_592, filesystem: "ext4", label: "System (örnek)", model: "Demo disk (gerçek donanım değil)", mountpoints: ["/"], removable: false, readOnly: false, used: 286_331_153_408, available: 225_779_037_184 },
  { name: "BABELOS-DATA", path: "D:", type: "part", size: 1_000_204_886_016, filesystem: "btrfs", label: "Data (örnek)", model: "Demo partition (gerçek donanım değil)", mountpoints: ["/home"], removable: false, readOnly: false, used: 240_000_000_000, available: 760_204_886_016 },
  { name: "BABELOS-USB", path: "E:", type: "part", size: 31_268_536_320, filesystem: "exfat", label: "USB (örnek)", model: "Removable demo (gerçek donanım değil)", mountpoints: [], removable: true, readOnly: false, used: null, available: null },
];

export async function operateDrive(action: "mount" | "unmount", device: string): Promise<{ ok: boolean; mountpoint?: string; error?: string }> {
  if (window.location.protocol !== "file:") return { ok: false, error: "Yerel disk işlemleri yalnız BabelOS masaüstünde kullanılabilir." };
  try {
    const response = await babeldFetch(`${BABELD_API}/runtime/storage/${action}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ device, confirm: true }), signal: AbortSignal.timeout(35_000),
    });
    const result = await response.json().catch(() => ({})) as { state?: string; mountpoint?: string; error?: string };
    return response.ok ? { ok: true, mountpoint: result.mountpoint } : { ok: false, error: result.error || `HTTP ${response.status}` };
  } catch (error) { return { ok: false, error: error instanceof Error ? error.message : "Yerel disk servisine erişilemiyor" }; }
}

export async function getDriveInventory(): Promise<DriveInventory> {
  if (window.location.protocol !== "file:") return { source: "demo", devices: DEMO_DRIVES };
  try {
    const response = await babeldFetch(`${BABELD_API}/runtime/storage/devices`, {
      signal: AbortSignal.timeout(6_000),
    });
    const data = await response.json().catch(() => ({})) as Partial<DriveInventory> & { error?: string };
    if (!response.ok || data.source !== "host" || !Array.isArray(data.devices)) {
      return { source: "unavailable", devices: [], error: data.error || `Envanter alınamadı (HTTP ${response.status})` };
    }
    return { source: "host", devices: data.devices };
  } catch (error) {
    return { source: "unavailable", devices: [], error: error instanceof Error ? error.message : "Yerel BabelOS servisine ulaşılamadı" };
  }
}
