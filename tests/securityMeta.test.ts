import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/* Ana uygulama CSP invariant'ları — index.html meta CSP'den okunur.
 * 'unsafe-eval' bilinçli ve gereklidir: runInSandbox runner'ı (0,eval)
 * kullanır (sandbox.ts); withAppCSP'li uygulama iframe'leri intersection
 * ile yine eval'siz kalır. Bu test tehlikeli sadeleşmeleri yakalar. */

const html = readFileSync("index.html", "utf-8");
const tag = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/);
assert.ok(tag, "index.html ana CSP meta'sı yok");
const csp = tag![1];
const directives = Object.fromEntries(
  csp.split(";").map((d) => {
    const [k, ...rest] = d.trim().split(/\s+/);
    return [k, rest];
  }),
);

test("CSP: tehlikeli direktifler kapalı", () => {
  assert.deepEqual(directives["object-src"], ["'none'"], "object-src 'none' olmalı");
  assert.deepEqual(directives["base-uri"], ["'none'"], "base-uri 'none' olmalı");
  assert.deepEqual(directives["form-action"], ["'none'"], "form-action 'none' olmalı");
  // frame-ancestors meta'da etkisiz olduğundan konmaz (güvenlik danışmanlığı).
  assert.equal(directives["frame-ancestors"], undefined, "frame-ancestors meta'da etkisiz — konmamalı");
});

test("CSP: script-src kuralları", () => {
  const scripts = directives["script-src"];
  assert.ok(scripts, "script-src yok");
  assert.ok(scripts.includes("'self'"), "script-src 'self' içermeli");
  assert.ok(scripts.includes("'unsafe-inline'"), "runner/bridge inline script gerektirir");
  assert.ok(scripts.includes("'unsafe-eval'"), "runInSandbox (0,eval) için 'unsafe-eval' şart");
  assert.ok(scripts.includes("https://js.puter.com"), "puter.js izinli olmalı (ai.ts dinamik load)");
  assert.ok(!scripts.includes("*"), "script-src wildcard olmamalı");
  // Güvenli alan: uygulama iframe'leri withAppCSP ile eval'siz — asıl koruma orada.
});

test("CSP: ağ ve çerçeve genişlikleri sınırlı", () => {
  const connect = directives["connect-src"];
  assert.ok(connect && connect.includes("'self'"), "connect-src 'self' içermeli");
  assert.ok(connect.includes("https:"), "Ollama/puter/Groq köprüleri https: ister");
  assert.ok(!connect.includes("*"), "connect-src wildcard olmamalı");
  const frames = directives["frame-src"];
  assert.ok(frames && frames.includes("blob:"), "frame-src blob: (sandbox iframe) içermeli");
});
