import test from "node:test";
import assert from "node:assert/strict";
import { fetchBabeldEvents, normalizeBabeldEvents } from "../src/os/events";

/* Olay Görüntüleyicisi istemci katmanı: babeld journal yanıtını normalleştirir,
   kullanılamaz durumu uydurma kayıt üretmeden taşır. */

test("events: babeld yanıtı olaylara çevrilir, bozuk satırlar elenir", () => {
  const report = normalizeBabeldEvents({
    available: true,
    error: null,
    total: 4,
    events: [
      { ts: 1700000100000, level: "warn", unit: "sshd.service", message: "uyarı mesajı" },
      { ts: 1700000000000, priority: 3, unit: "babeld.service", message: "hata oluştu" },
      { ts: -5, priority: 7, message: "hata ayıklama" },
      { ts: 1, level: "bilinmez", message: "" },
      null,
      { message: 42 },
    ],
  });
  assert.equal(report.available, true);
  assert.equal(report.error, null);
  assert.equal(report.events.length, 3);
  assert.equal(report.events[0].level, "warn");
  assert.equal(report.events[1].level, "err", "priority 3 → err");
  assert.equal(report.events[1].unit, "babeld.service");
  assert.equal(report.events[2].level, "debug", "priority 7 → debug");
  assert.equal(report.events[2].ts, 0, "negatif zaman sıfıra kenetlenir");
  assert.equal(report.events[2].unit, "");
});

test("events: kullanılamaz yanıt boş liste ve hatayla döner", () => {
  assert.deepEqual(normalizeBabeldEvents(null), { available: false, events: [], error: "unavailable" });
  assert.deepEqual(normalizeBabeldEvents({ available: false, error: "journalctl kullanılamıyor", events: [{ message: "x" }] }), {
    available: false,
    events: [],
    error: "journalctl kullanılamıyor",
  });
  assert.equal(normalizeBabeldEvents({ events: [] }).available, false, "available alanı yoksa kullanılamaz sayılır");
});

test("events: envanter çekilir; HTTP/bağlantı hatası uydurmasız taşınır", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = (async () => new Response(JSON.stringify({
      available: true,
      error: null,
      events: [{ ts: 1700000100000, level: "info", unit: "cron.service", message: "iş tamam" }],
    }), { status: 200, headers: { "content-type": "application/json" } })) as typeof fetch;
    const ok = await fetchBabeldEvents();
    assert.equal(ok.available, true);
    assert.equal(ok.events[0].message, "iş tamam");

    globalThis.fetch = (async () => new Response("{}", { status: 503 })) as typeof fetch;
    const down = await fetchBabeldEvents();
    assert.equal(down.available, false);
    assert.match(down.error ?? "", /503/);

    globalThis.fetch = (async () => { throw new Error("ECONNREFUSED"); }) as typeof fetch;
    const refused = await fetchBabeldEvents();
    assert.equal(refused.available, false);
    assert.match(refused.error ?? "", /ECONNREFUSED/);
  } finally {
    globalThis.fetch = original;
  }
});
