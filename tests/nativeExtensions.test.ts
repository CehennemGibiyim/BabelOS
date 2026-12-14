import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import type { NodeModule } from "node:module";

const requireCjs = createRequire(import.meta.url);

// Electron ikiliği bu ortamda indirilemiyor; extensions.cjs yalnızca üst
// düzeyde `require("electron")` yaptığı için önbelleğe sahte modül koyuyoruz.
const electronPath = requireCjs.resolve("electron");
requireCjs.cache[electronPath] = {
  id: electronPath,
  filename: electronPath,
  loaded: true,
  exports: {},
  path: electronPath,
  children: [],
} as unknown as NodeModule;

const native = requireCjs("../native/extensions.cjs") as {
  sanitizeManifest: (manifest: Record<string, unknown>) => Record<string, unknown>;
  scriptPreloadSource: (manifest: { matches: string[]; script: string }) => string;
  rulePreloadSource: (rules: unknown[]) => string;
};

const scriptManifest = (extra: Record<string, unknown> = {}) => ({
  format: "babelos.extension",
  id: "test-betik",
  name: "Test Betiği",
  kind: "script",
  script: "document.documentElement.dataset.ran = '1';",
  matches: ["127.0.0.1", "Example.COM"],
  permissionNote: "Bu betik test sayfasında çalışır.",
  ...extra,
});

test("native sanitize keeps the signing fingerprint and normalizes hosts", () => {
  const clean = native.sanitizeManifest(scriptManifest({ signerKeyId: "a".repeat(32) }));
  assert.equal(clean.signerKeyId, "a".repeat(32));
  // Genişletici normalizeHost ile aynı: IP kalıpları geçerli, büyük harf küçülür.
  assert.deepEqual(clean.matches, ["127.0.0.1", "example.com"]);

  const dropped = native.sanitizeManifest(scriptManifest({ signerKeyId: "bozuk" }));
  assert.equal("signerKeyId" in dropped, false);
});

test("script preload returns before running anything on undeclared hosts", () => {
  const source = native.scriptPreloadSource({ matches: ["127.0.0.1"], script: "window.__ran = true;" });
  assert.match(source, /location\.hostname/);
  assert.match(source, /endsWith/);
  // Koruma, betik gövdesinden ÖNCE gelir.
  assert.ok(source.indexOf("MATCHES.some") < source.indexOf("window.__ran"));
  const guardLine = source.split("\n").find((line) => line.includes("MATCHES.some"));
  assert.ok(guardLine && /return;/.test(guardLine), "host uymazsa erken dönüş olmalı");
});

test("rule preloads only touch style and never execute script", () => {
  const source = native.rulePreloadSource([{ id: "r", urls: [{ type: "domain", value: "example.com" }], hide: ["aside"] }]);
  assert.match(source, /display: none/);
  assert.doesNotMatch(source, /eval|Function\(/);
});
