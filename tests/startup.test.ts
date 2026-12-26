import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  fetchStartupEntries,
  normalizeStartup,
  setStartupEnabled,
} from "../src/os/startup.ts";

/* Başlangıç istemci katmanı: babeld autostart yanıtını normalleştirir,
   hataları uydurmadan taşır, değiştirmede yalnız onaylı gövde yollar. */

describe("normalizeStartup", () => {
  it("geçerli satırları alır, bozuk satırları eler", () => {
    const out = normalizeStartup({
      source: "host",
      entries: [
        { id: "ornek.desktop", name: "Örnek", exec: "ornek --flag", icon: "ornek", enabled: true },
        { id: "eski.desktop.disabled", name: "Eski", exec: "eski", enabled: false },
        { id: "", name: "idsiz" },
        { name: "adsız kayıt" },
        { id: "ad-yok.desktop" },
        "çöp",
        null,
      ],
    });
    assert.equal(out.length, 2);
    assert.deepEqual(out[0], { id: "ornek.desktop", name: "Örnek", exec: "ornek --flag", icon: "ornek", enabled: true });
    assert.equal(out[1].enabled, false);
    assert.equal(out[1].exec, "eski");
    assert.equal(out[1].icon, "", "eksik alan boş dizgeye düşer");
  });

  it("biçimsiz yüklerde boş döner", () => {
    assert.deepEqual(normalizeStartup(null), []);
    assert.deepEqual(normalizeStartup({}), []);
    assert.deepEqual(normalizeStartup({ entries: "liste değil" }), []);
  });
});

describe("fetchStartupEntries", () => {
  it("envanter çekilir; HTTP/ağ hatası uydurmasız taşınır", async () => {
    const original = globalThis.fetch;
    try {
      globalThis.fetch = (async () => new Response(JSON.stringify({
        source: "host",
        entries: [{ id: "a.desktop", name: "A", exec: "a", icon: "", enabled: true }],
      }), { status: 200, headers: { "content-type": "application/json" } })) as typeof fetch;
      const ok = await fetchStartupEntries();
      assert.equal(ok.available, true);
      assert.equal(ok.entries.length, 1);
      assert.equal(ok.error, null);

      globalThis.fetch = (async () => new Response("{}", { status: 503 })) as typeof fetch;
      const down = await fetchStartupEntries();
      assert.equal(down.available, false);
      assert.deepEqual(down.entries, []);
      assert.match(down.error ?? "", /503/);

      globalThis.fetch = (async () => { throw new Error("ECONNREFUSED"); }) as typeof fetch;
      const refused = await fetchStartupEntries();
      assert.equal(refused.available, false);
      assert.match(refused.error ?? "", /ECONNREFUSED/);
    } finally {
      globalThis.fetch = original;
    }
  });
});

describe("setStartupEnabled", () => {
  it("yalnız id + enabled + confirm=true gövdesiyle gider, sunucu hatası taşınır", async () => {
    const original = globalThis.fetch;
    const calls: Array<{ url: string; body: unknown }> = [];
    try {
      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        calls.push({ url: String(input), body: init?.body ? JSON.parse(String(init.body)) : null });
        return new Response(JSON.stringify({ id: "ornek.desktop.disabled", enabled: false }), { status: 200 });
      }) as typeof fetch;
      const ok = await setStartupEnabled("ornek.desktop", false);
      assert.equal(ok.ok, true);
      assert.equal(calls.length, 1);
      assert.match(calls[0].url, /\/runtime\/startup\/toggle$/);
      assert.deepEqual(calls[0].body, { id: "ornek.desktop", enabled: false, confirm: true });

      globalThis.fetch = (async () => new Response(JSON.stringify({ error: "geçersiz başlangıç kaydı" }), { status: 409 })) as typeof fetch;
      const refused = await setStartupEnabled("../x.desktop", true);
      assert.equal(refused.ok, false);
      assert.match(refused.error ?? "", /geçersiz/);
    } finally {
      globalThis.fetch = original;
    }
  });
});
