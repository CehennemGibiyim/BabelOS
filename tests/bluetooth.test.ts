import test from "node:test";
import assert from "node:assert/strict";
import { connectBluetoothDevice, fetchBabeldBluetooth, normalizeBabeldBluetooth, setBluetoothPower } from "../src/os/bluetooth";

/* Bluetooth istemci katmanı: babeld yanıtını normalleştirir,
   kullanılamaz durumu uydurma aygıt üretmeden taşır. */

test("bluetooth: babeld yanıtı denetleyici + aygıtlara çevrilir, bozuk satırlar elenir", () => {
  const report = normalizeBabeldBluetooth({
    available: true,
    error: null,
    controller: { address: "AA:BB:CC:DD:EE:FF", name: "test-host", powered: true, discoverable: false, pairable: true },
    devices: [
      { address: "11:22:33:44:55:66", name: "Kulaklık", paired: true, connected: true, icon: "audio-headset" },
      { address: "77:88:99:AA:BB:CC", name: "Fare", paired: "yes", connected: false },
      { name: "adres yok" },
      null,
      "bozuk",
    ],
  });
  assert.equal(report.available, true);
  assert.equal(report.error, null);
  assert.equal(report.controller?.name, "test-host");
  assert.equal(report.controller?.powered, true);
  assert.equal(report.controller?.discoverable, false);
  assert.equal(report.devices.length, 2);
  assert.equal(report.devices[0].connected, true);
  assert.equal(report.devices[1].paired, false, "yalnız true boolean kabul edilir");
});

test("bluetooth: kullanılamaz yanıt boş liste ve hatayla döner", () => {
  assert.deepEqual(normalizeBabeldBluetooth(null), { available: false, controller: null, devices: [], error: "unavailable" });
  const down = normalizeBabeldBluetooth({ available: false, error: "bluetoothctl kullanılamıyor", controller: { name: "x" }, devices: [{ address: "11:22:33:44:55:66" }] });
  assert.equal(down.available, false);
  assert.equal(down.controller, null);
  assert.deepEqual(down.devices, []);
  assert.equal(down.error, "bluetoothctl kullanılamıyor");
});

test("bluetooth: envanter çekilir; HTTP/bağlantı hatası uydurmasız taşınır", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = (async () => new Response(JSON.stringify({
      available: true,
      controller: { address: "AA:BB:CC:DD:EE:FF", name: "test-host", powered: true },
      devices: [{ address: "11:22:33:44:55:66", name: "Kulaklık", paired: true, connected: false }],
    }), { status: 200, headers: { "content-type": "application/json" } })) as typeof fetch;
    const ok = await fetchBabeldBluetooth();
    assert.equal(ok.available, true);
    assert.equal(ok.devices[0].name, "Kulaklık");

    globalThis.fetch = (async () => new Response("{}", { status: 503 })) as typeof fetch;
    const down = await fetchBabeldBluetooth();
    assert.equal(down.available, false);
    assert.match(down.error ?? "", /503/);

    globalThis.fetch = (async () => { throw new Error("ECONNREFUSED"); }) as typeof fetch;
    const refused = await fetchBabeldBluetooth();
    assert.equal(refused.available, false);
    assert.match(refused.error ?? "", /ECONNREFUSED/);
  } finally {
    globalThis.fetch = original;
  }
});

test("bluetooth: güç ve bağlantı eylemleri confirm=true ile POST eder, hata dürüstçe döner", async () => {
  const original = globalThis.fetch;
  const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
  try {
    globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
      calls.push({ url: String(url), body: JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown> });
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json" } });
    }) as typeof fetch;
    assert.equal((await setBluetoothPower(false)).ok, true);
    assert.match(calls[0].url, /\/runtime\/bluetooth\/power$/);
    assert.deepEqual(calls[0].body, { power: false, confirm: true });
    assert.equal((await connectBluetoothDevice("11:22:33:44:55:66", true)).ok, true);
    assert.match(calls[1].url, /\/runtime\/bluetooth\/connect$/);
    assert.deepEqual(calls[1].body, { address: "11:22:33:44:55:66", connect: true, confirm: true });

    globalThis.fetch = (async () => new Response(JSON.stringify({ error: "bilinmeyen aygıt" }), { status: 409 })) as typeof fetch;
    const bad = await connectBluetoothDevice("00:11:22:33:44:55", true);
    assert.equal(bad.ok, false);
    assert.equal(bad.error, "bilinmeyen aygıt");
  } finally {
    globalThis.fetch = original;
  }
});
