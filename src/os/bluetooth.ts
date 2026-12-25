/* ------------------------------------------------------------------ *
 *  Ana bilgisayar Bluetooth durumu — babeld GET /runtime/bluetooth
 *  (bluetoothctl show/devices/info) + güç/bağlantı eylemleri.
 *  bluetoothctl yoksa available=false ve hata dürüstçe döner —
 *  uydurma aygıt üretilmez. Web demosunda babeld yoktur.
 * ------------------------------------------------------------------ */

import { apiBase, babeldFetch } from "./babeld";

export interface BluetoothController {
  address: string;
  name: string;
  powered: boolean;
  discoverable: boolean;
  pairable: boolean;
}

export interface BluetoothDevice {
  address: string;
  name: string;
  paired: boolean;
  connected: boolean;
  icon: string;
}

export interface BluetoothReport {
  available: boolean;
  controller: BluetoothController | null;
  devices: BluetoothDevice[];
  error: string | null;
}

const str = (value: unknown): string => (typeof value === "string" ? value : "");
const bool = (value: unknown): boolean => value === true;
const obj = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

/** babeld yanıtını Bluetooth raporuna çevirir; bozuk satırlar elenir. */
export function normalizeBabeldBluetooth(payload: unknown): BluetoothReport {
  const root = obj(payload);
  if (!root) return { available: false, controller: null, devices: [], error: "unavailable" };
  const available = root.available === true;
  const ctrl = obj(root.controller);
  const controller: BluetoothController | null = available && ctrl
    ? {
        address: str(ctrl.address),
        name: str(ctrl.name),
        powered: bool(ctrl.powered),
        discoverable: bool(ctrl.discoverable),
        pairable: bool(ctrl.pairable),
      }
    : null;
  const devices: BluetoothDevice[] = [];
  if (available && Array.isArray(root.devices)) {
    for (const raw of root.devices) {
      const it = obj(raw);
      if (!it) continue;
      const address = str(it.address);
      if (!address) continue;
      devices.push({
        address,
        name: str(it.name),
        paired: bool(it.paired),
        connected: bool(it.connected),
        icon: str(it.icon),
      });
    }
  }
  return { available, controller, devices, error: available ? null : str(root.error) || "unavailable" };
}

async function fetchReport(path: string, timeoutMs = 8000): Promise<BluetoothReport> {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await babeldFetch(`${apiBase()}${path}`, {
      signal: controller?.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return normalizeBabeldBluetooth((await res.json()) as unknown);
  } catch (e) {
    return { available: false, controller: null, devices: [], error: e instanceof Error ? e.message : String(e) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function fetchBabeldBluetooth(timeoutMs = 8000): Promise<BluetoothReport> {
  return fetchReport("/runtime/bluetooth", timeoutMs);
}

async function postAction(path: string, body: Record<string, unknown>): Promise<{ ok: boolean; error?: string }> {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 15000) : null;
  try {
    const res = await babeldFetch(`${apiBase()}${path}`, {
      method: "POST",
      signal: controller?.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, confirm: true }),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      return { ok: false, error: data?.error || `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Bluetooth denetleyici gücünü açar/kapatır (bluetoothctl power). */
export function setBluetoothPower(power: boolean): Promise<{ ok: boolean; error?: string }> {
  return postAction("/runtime/bluetooth/power", { power });
}

/** Eşleştirilmiş aygıtı bağlar/bağlantıyı keser (bluetoothctl connect/disconnect). */
export function connectBluetoothDevice(address: string, connect: boolean): Promise<{ ok: boolean; error?: string }> {
  return postAction("/runtime/bluetooth/connect", { address, connect });
}
