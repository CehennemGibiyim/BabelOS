import test from "node:test";
import assert from "node:assert/strict";
import { fetchBabeldAudio, normalizeBabeldAudio, setAudioMuted, setAudioVolume, setDefaultAudio } from "../src/os/audio";

/* Ses istemci katmanı: babeld yanıtını normalleştirir,
   kullanılamaz durumu uydurma aygıt/düzey üretmeden taşır. */

test("audio: babeld yanıtı uçlara çevrilir, bozuk satırlar elenir", () => {
  const report = normalizeBabeldAudio({
    available: true,
    error: null,
    defaultSink: "alsa_output.test",
    defaultSource: "alsa_input.test",
    sinks: [
      { name: "alsa_output.test", volume: 65, muted: false },
      { name: "alsa_output.usb", volume: "65", muted: "no" },
      { volume: 10 },
      null,
    ],
    sources: [{ name: "alsa_input.test", volume: 50.7, muted: true }],
  });
  assert.equal(report.available, true);
  assert.equal(report.defaultSink, "alsa_output.test");
  assert.equal(report.sinks.length, 2);
  assert.equal(report.sinks[0].volume, 65);
  assert.equal(report.sinks[1].volume, null, "sayı olmayan düzey null olur");
  assert.equal(report.sinks[1].muted, null, "boolean olmayan sessiz durumu null olur");
  assert.equal(report.sources[0].volume, 50, "ondalıklı düzey kırpılır");
  assert.equal(report.sources[0].muted, true);
});

test("audio: kullanılamaz yanıt boş listeler ve hatayla döner", () => {
  assert.deepEqual(normalizeBabeldAudio(null), { available: false, defaultSink: "", defaultSource: "", sinks: [], sources: [], error: "unavailable" });
  const down = normalizeBabeldAudio({ available: false, error: "pactl kullanılamıyor", sinks: [{ name: "x", volume: 1 }] });
  assert.equal(down.available, false);
  assert.deepEqual(down.sinks, []);
  assert.equal(down.error, "pactl kullanılamıyor");
});

test("audio: envanter çekilir; HTTP/bağlantı hatası uydurmasız taşınır", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = (async () => new Response(JSON.stringify({
      available: true,
      defaultSink: "alsa_output.test",
      defaultSource: "",
      sinks: [{ name: "alsa_output.test", volume: 65, muted: false }],
      sources: [],
    }), { status: 200, headers: { "content-type": "application/json" } })) as typeof fetch;
    const ok = await fetchBabeldAudio();
    assert.equal(ok.available, true);
    assert.equal(ok.sinks[0].name, "alsa_output.test");

    globalThis.fetch = (async () => new Response("{}", { status: 503 })) as typeof fetch;
    const down = await fetchBabeldAudio();
    assert.equal(down.available, false);
    assert.match(down.error ?? "", /503/);

    globalThis.fetch = (async () => { throw new Error("ECONNREFUSED"); }) as typeof fetch;
    const refused = await fetchBabeldAudio();
    assert.equal(refused.available, false);
    assert.match(refused.error ?? "", /ECONNREFUSED/);
  } finally {
    globalThis.fetch = original;
  }
});

test("audio: düzey/sessiz/varsayılan eylemleri POST eder, düzey 0-150 aralığına kenetlenir", async () => {
  const original = globalThis.fetch;
  const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
  try {
    globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
      calls.push({ url: String(url), body: JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown> });
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json" } });
    }) as typeof fetch;
    assert.equal((await setAudioVolume("sink", "alsa_output.test", 999)).ok, true);
    assert.match(calls[0].url, /\/runtime\/audio\/volume$/);
    assert.deepEqual(calls[0].body, { kind: "sink", name: "alsa_output.test", volume: 150, confirm: true });
    assert.equal((await setAudioMuted("source", "alsa_input.test", true)).ok, true);
    assert.deepEqual(calls[1].body, { kind: "source", name: "alsa_input.test", muted: true, confirm: true });
    assert.equal((await setDefaultAudio("sink", "alsa_output.usb")).ok, true);
    assert.match(calls[2].url, /\/runtime\/audio\/default$/);
    assert.deepEqual(calls[2].body, { kind: "sink", name: "alsa_output.usb", confirm: true });

    globalThis.fetch = (async () => new Response(JSON.stringify({ error: "bilinmeyen ses aygıtı" }), { status: 409 })) as typeof fetch;
    const bad = await setAudioVolume("sink", "yok", 10);
    assert.equal(bad.ok, false);
    assert.equal(bad.error, "bilinmeyen ses aygıtı");
  } finally {
    globalThis.fetch = original;
  }
});
