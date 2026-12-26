import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hostSearchEntries, normalizeHostSearch, searchHostFiles, type HostFileHit } from "../src/os/hostSearch.ts";
import { buildFileEntries, hostOpenDir, searchEntries } from "../src/os/searchIndex.ts";
import { seedDisk } from "../src/os/fs.ts";

const hit = (over: Partial<HostFileHit>): HostFileHit => ({
  name: "proje-raporu.pdf", path: "/home/babel/Belgeler/proje-raporu.pdf",
  relative: "Belgeler/proje-raporu.pdf", isDir: false, size: 2048, ...over,
});

describe("normalizeHostSearch", () => {
  it("geçerli satırları alır, dizin boyutunu null'a çevirir", () => {
    const out = normalizeHostSearch({
      source: "host",
      items: [
        { name: "a.txt", path: "/home/babel/a.txt", relative: "a.txt", isDir: false, size: 12.6 },
        { name: "Klasör", path: "/home/babel/Klasör", relative: "Klasör", isDir: true, size: 4096 },
        { name: "tip", path: "/home/babel/tip", relative: "tip", type: "dir" },
      ],
    });
    assert.equal(out.length, 3);
    assert.equal(out[0].size, 13);
    assert.equal(out[1].size, null);
    assert.equal(out[2].isDir, true);
  });

  it("bozuk satırları eler (ad yok, göreli yol, negatif boyut sıfırlanır)", () => {
    const out = normalizeHostSearch({
      items: [
        { name: "", path: "/home/babel/x", relative: "x" },
        { name: "x", path: "goreceli/x", relative: "x" },
        { name: "neg", path: "/home/babel/neg", relative: "neg", isDir: false, size: -5 },
        "çöp",
        null,
      ],
    });
    assert.deepEqual(out.map(h => h.name), ["neg"]);
    assert.equal(out[0].size, 0);
    assert.equal(out[0].relative, "neg");
  });

  it("biçimsiz yüklerde boş döner", () => {
    assert.deepEqual(normalizeHostSearch(null), []);
    assert.deepEqual(normalizeHostSearch({}), []);
    assert.deepEqual(normalizeHostSearch({ items: "yok" }), []);
  });
});

describe("hostSearchEntries / hostOpenDir", () => {
  it("id öneki, ipucu ve host bayrağını üretir", () => {
    const [file, dir, top] = hostSearchEntries([
      hit({}),
      hit({ name: "Projeler", path: "/home/babel/Projeler", relative: "Projeler", isDir: true }),
      hit({ name: "kök.txt", path: "/home/babel/kök.txt", relative: "kök.txt" }),
    ]);
    assert.equal(file.id, "host:/home/babel/Belgeler/proje-raporu.pdf");
    assert.equal(file.host, true);
    assert.equal(file.kind, "file");
    assert.equal(file.hint, "Belgeler");
    assert.equal(dir.hint, "~");
    assert.equal(top.hint, "~");
  });

  it("hostOpenDir dosyada üst dizini, dizinde kendisini döner", () => {
    const [file, dir] = hostSearchEntries([
      hit({}),
      hit({ name: "Projeler", path: "/home/babel/Projeler", relative: "Projeler", isDir: true }),
    ]);
    assert.equal(hostOpenDir(file), "/home/babel/Belgeler");
    assert.equal(hostOpenDir(dir), "/home/babel/Projeler");
  });

  it("host girdileri file grubunda sanal girdilerle yarışır", () => {
    const entries = [...buildFileEntries(seedDisk()), ...hostSearchEntries([hit({})])];
    const grouped = searchEntries(entries, "proje-raporu");
    assert.equal(grouped.file.length, 1);
    assert.equal(grouped.file[0].host, true);
    assert.equal(hostOpenDir(grouped.file[0]), "/home/babel/Belgeler");
  });
});

describe("searchHostFiles", () => {
  it("2 karakterden kısa sorguda ağa çıkmaz", async () => {
    let calls = 0;
    const original = globalThis.fetch;
    globalThis.fetch = (async () => { calls++; throw new Error("ağ yok"); }) as typeof fetch;
    try {
      assert.deepEqual(await searchHostFiles(" a "), []);
      assert.equal(calls, 0);
    } finally {
      globalThis.fetch = original;
    }
  });

  it("yanıtı normalize eder ve sorguyu URL'e kodlar; hata/bozuk yanıt [] olur", async () => {
    const original = globalThis.fetch;
    const seen: string[] = [];
    globalThis.fetch = (async (url: unknown) => {
      seen.push(String(url));
      return { ok: true, status: 200, json: async () => ({ items: [{ name: "rapor", path: "/home/babel/rapor", relative: "rapor", isDir: false, size: 3 }] }) };
    }) as typeof fetch;
    try {
      const hits = await searchHostFiles("rapor & özet");
      assert.equal(hits.length, 1);
      assert.match(seen[0], /\/runtime\/files\/search\?q=/);
      assert.ok(seen[0].includes("rapor%20%26%20%C3%B6zet"));

      globalThis.fetch = (async () => ({ ok: false, status: 503, json: async () => ({}) })) as typeof fetch;
      assert.deepEqual(await searchHostFiles("rapor"), []);

      globalThis.fetch = (async () => { throw new Error("kapalı"); }) as typeof fetch;
      assert.deepEqual(await searchHostFiles("rapor"), []);
    } finally {
      globalThis.fetch = original;
    }
  });
});
