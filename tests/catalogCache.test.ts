import test from "node:test";
import assert from "node:assert/strict";

const memory = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => { memory.set(key, value); },
    removeItem: (key: string) => { memory.delete(key); },
    clear: () => memory.clear(),
  },
});

const { clearCatalogCache, normalizeCatalogUrl, readCatalogCache, writeCatalogCache } = await import("../src/os/catalog");

test("catalog URLs must be plain HTTPS on port 443", () => {
  assert.equal(normalizeCatalogUrl("https://example.com/katalog.bcatalog"), "https://example.com/katalog.bcatalog");
  assert.equal(normalizeCatalogUrl("https://example.com:443/x"), "https://example.com/x");
  assert.equal(normalizeCatalogUrl("https://example.com/x#frag"), "https://example.com/x");
  for (const bad of [
    "http://example.com/x",
    "ftp://example.com/x",
    "https://user:pass@example.com/x",
    "https://example.com:8443/x",
    "javascript:alert(1)",
    "",
    "   ",
  ]) {
    assert.throws(() => normalizeCatalogUrl(bad), bad);
  }
});

test("the cache stores only valid shapes and can be cleared", () => {
  memory.clear();
  assert.equal(readCatalogCache(), null);
  writeCatalogCache({ url: "https://example.com/k", text: "{\"format\":\"babelos.catalog\"}", fetchedAt: 1, status: "unsigned" });
  const read = readCatalogCache();
  assert.equal(read?.url, "https://example.com/k");
  assert.equal(read?.status, "unsigned");
  clearCatalogCache();
  assert.equal(readCatalogCache(), null);

  // Corrupt entries are ignored rather than crashing the store.
  memory.set("babelos.catalog.cache.v1", "not json");
  assert.equal(readCatalogCache(), null);
  memory.set("babelos.catalog.cache.v1", JSON.stringify({ url: 5 }));
  assert.equal(readCatalogCache(), null);
});
