import test from "node:test";
import assert from "node:assert/strict";
import {
  fetchHostProcesses,
  normalizeBabeldProcesses,
  normalizeSystemLoad,
  rssLabel,
  terminateHostProcess,
} from "../src/os/processes";

/* Görev Yöneticisi istemci katmanı: babeld süreç yanıtını normalleştirir,
   hataları uydurmadan taşır, sonlandırmayı yalnız onaylı gövdeyle yollar. */

test("processes: babeld yanıtı süreçlere çevrilir, bozuk satırlar elenir", () => {
  const report = normalizeBabeldProcesses({
    source: "host",
    total: 3,
    processes: [
      { pid: 4242, ppid: 1, name: "hyprland", state: "S", cpuPercent: 12.5, rssKb: 204800, memPercent: 1.25, user: "babel" },
      { pid: 0, name: "sıfır" },
      { pid: "x", name: "metin pid" },
      null,
      { pid: 77, cpuPercent: -5, rssKb: -100 },
    ],
  });
  assert.equal(report.processes.length, 2);
  assert.equal(report.total, 3);
  const [first, second] = report.processes;
  assert.equal(first.name, "hyprland");
  assert.equal(first.ppid, 1);
  assert.equal(first.user, "babel");
  assert.equal(second.name, "#77", "adsız süreç pid ile etiketlenir");
  assert.equal(second.state, "?");
  assert.equal(second.cpuPercent, 0, "negatif CPU sıfıra kenetlenir");
  assert.equal(second.rssKb, 0);
});

test("processes: bozuk üst yanıt boş rapor döner", () => {
  assert.deepEqual(normalizeBabeldProcesses(null), { processes: [], total: 0 });
  assert.deepEqual(normalizeBabeldProcesses("çöp"), { processes: [], total: 0 });
  assert.deepEqual(normalizeBabeldProcesses({ processes: "liste değil" }), { processes: [], total: 0 });
});

test("processes: rss etiketi MB'a çevirir", () => {
  assert.equal(rssLabel(204800), "200 MB");
  assert.equal(rssLabel(0), "0 MB");
  assert.equal(rssLabel(-1), "0 MB");
});

test("processes: envanter çekilir; HTTP hatası uydurmasız taşınır", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = (async () => new Response(JSON.stringify({
      source: "host",
      total: 1,
      processes: [{ pid: 1, ppid: 0, name: "systemd", state: "S", cpuPercent: 0, rssKb: 10240, memPercent: 0.1, user: "root" }],
      system: { cpuPercent: 23.4, memPercent: 41.2, memTotalKb: 16777216, memUsedKb: 6912000 },
    }), { status: 200, headers: { "content-type": "application/json" } })) as typeof fetch;
    const ok = await fetchHostProcesses();
    assert.equal(ok.available, true);
    assert.equal(ok.processes[0].name, "systemd");
    assert.equal(ok.error, null);
    assert.deepEqual(ok.system, { cpuPercent: 23.4, memPercent: 41.2, memTotalKb: 16777216, memUsedKb: 6912000 });

    globalThis.fetch = (async () => new Response("{}", { status: 503 })) as typeof fetch;
    const down = await fetchHostProcesses();
    assert.equal(down.available, false);
    assert.deepEqual(down.processes, []);
    assert.equal(down.system, null);
    assert.match(down.error ?? "", /503/);

    globalThis.fetch = (async () => { throw new Error("ECONNREFUSED"); }) as typeof fetch;
    const refused = await fetchHostProcesses();
    assert.equal(refused.available, false);
    assert.match(refused.error ?? "", /ECONNREFUSED/);
  } finally {
    globalThis.fetch = original;
  }
});

test("processes: sistem toplamları kenetlenir, yüzde yoksa null döner (uydurma yok)", () => {
  assert.deepEqual(
    normalizeSystemLoad({ cpuPercent: 130, memPercent: -4, memTotalKb: 1000.9, memUsedKb: -2 }),
    { cpuPercent: 100, memPercent: 0, memTotalKb: 1000, memUsedKb: 0 },
  );
  assert.deepEqual(
    normalizeSystemLoad({ cpuPercent: null, memPercent: 55 }),
    { cpuPercent: null, memPercent: 55, memTotalKb: 0, memUsedKb: 0 },
  );
  assert.equal(normalizeSystemLoad({ cpuPercent: "çok", memPercent: null }), null);
  assert.equal(normalizeSystemLoad(null), null);
  assert.equal(normalizeSystemLoad(undefined), null);
});

test("processes: sonlandırma yalnız pid + confirm=true gövdesiyle gider, sunucu hatası taşınır", async () => {
  const original = globalThis.fetch;
  const calls: Array<{ url: string; body: unknown }> = [];
  try {
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), body: init?.body ? JSON.parse(String(init.body)) : null });
      return new Response(JSON.stringify({ state: "terminating", pid: 4242, signal: "SIGTERM" }), { status: 200 });
    }) as typeof fetch;
    const ok = await terminateHostProcess(4242);
    assert.equal(ok.ok, true);
    assert.equal(calls.length, 1);
    assert.match(calls[0].url, /\/runtime\/processes\/kill$/);
    assert.deepEqual(calls[0].body, { pid: 4242, confirm: true });

    globalThis.fetch = (async () => new Response(JSON.stringify({ error: "babeld'in üst süreçleri korunur (init/oturum)" }), { status: 409 })) as typeof fetch;
    const refused = await terminateHostProcess(1);
    assert.equal(refused.ok, false);
    assert.match(refused.error ?? "", /korunur/);
  } finally {
    globalThis.fetch = original;
  }
});
