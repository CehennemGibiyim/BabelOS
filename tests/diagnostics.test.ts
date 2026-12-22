import test from "node:test";
import assert from "node:assert/strict";
import {
  buildDiagnosticContext,
  buildDiagnosticPrompt,
  collectLocalDiagnostics,
  fetchBabeldDiagnostics,
  formatDiagnosticsSummary,
  summarizeLocalDiagnostics,
  type LocalDiagnostics,
  type RemoteDiagnostics,
} from "../src/os/diagnostics";

const fakeLocal: LocalDiagnostics = {
  generatedAt: "2026-12-22T00:00:00.000Z",
  appVersion: "0.0.0-test",
  userAgent: "BabelOSTest/1.0",
  platform: "Linux x86_64",
  language: "tr-TR",
  online: true,
  timeZone: "Europe/Istanbul",
  viewport: { width: 1280, height: 800, devicePixelRatio: 1 },
  storage: { usageBytes: 10 * 1024 * 1024, quotaBytes: 100 * 1024 * 1024 },
  jsHeapMb: 12.5,
};

const fakeRemote: RemoteDiagnostics = {
  available: true,
  error: null,
  data: {
    runtime: "babeld",
    version: "1.0.0",
    summary: ["Başarısız systemd birimi yok ya da sorgulanamadı.", "Ollama: çalışıyor; modeller: llama3.2"],
    failedUnits: [],
    services: { ollama: "active" },
  },
};

test("diagnostics: yerel anlık görüntü alanları ve özeti", async () => {
  const d = await collectLocalDiagnostics();
  assert.equal(typeof d.generatedAt, "string");
  assert.ok(!Number.isNaN(Date.parse(d.generatedAt)));
  assert.equal(typeof d.online, "boolean");
  assert.ok(d.appVersion.length > 0);
  const lines = summarizeLocalDiagnostics(d);
  assert.ok(lines.some((l) => l.startsWith("Uygulama sürümü:")));
  assert.ok(lines.some((l) => l.includes("Ağ durumu")));
});

test("diagnostics: istem bağlamı soruyu, veriyi ve güvenlik sınırını içerir", () => {
  const prompt = buildDiagnosticPrompt("Ollama neden yanıt vermiyor?", fakeLocal, fakeRemote);
  assert.match(prompt, /Ollama neden yanıt vermiyor\?/);
  assert.match(prompt, /Başarısız systemd birimi yok/);
  assert.match(prompt, /çalıştırdığını iddia etme/);
  assert.match(prompt, /uydurma/);
});

test("diagnostics: bağlam uzun veride kısaltılır", () => {
  const big: RemoteDiagnostics = { available: true, error: null, data: { summary: ["x".repeat(20000)] } };
  const ctx = buildDiagnosticContext(fakeLocal, big);
  assert.ok(ctx.length <= 14100, `bağlam sınırı aşıldı: ${ctx.length}`);
  assert.match(ctx, /kısaltıldı/);
});

test("diagnostics: babeld yoksa dürüst erişilemez durumu", () => {
  const remote: RemoteDiagnostics = { available: false, data: null, error: "HTTP 404" };
  const lines = formatDiagnosticsSummary(fakeLocal, remote);
  assert.ok(lines.some((l) => l.includes("erişilemedi")));
  const prompt = buildDiagnosticPrompt("soru", fakeLocal, remote);
  assert.match(prompt, /"available": false/);
});

test("diagnostics: babeld fetch yanıtı ayrıştırılır, hata yakalanır", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = (async () => ({
      ok: true,
      status: 200,
      json: async () => fakeRemote.data,
    })) as unknown as typeof fetch;
    const ok = await fetchBabeldDiagnostics(1000);
    assert.equal(ok.available, true);
    assert.equal(ok.data?.runtime, "babeld");

    globalThis.fetch = (async () => {
      throw new Error("bağlantı yok");
    }) as unknown as typeof fetch;
    const bad = await fetchBabeldDiagnostics(1000);
    assert.equal(bad.available, false);
    assert.match(bad.error ?? "", /bağlantı yok/);
  } finally {
    globalThis.fetch = original;
  }
});
