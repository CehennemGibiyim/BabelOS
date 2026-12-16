import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/* Ana uygulama CSP meta doğrulaması — index.html web kabuğu için tek güvenlik
   katmanıdır (iframe/sandbox ayrı dünyadır, header yok → meta ile sıkılaşır). */

const html = readFileSync(join(process.cwd(), "index.html"), "utf8");

test("security: index.html ana uygulama CSP meta'sı içeriyor", () => {
  const m = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/);
  assert.ok(m, "CSP meta etiketi yok");
  const csp = m![1];
  assert.match(csp, /object-src 'none'/, "object-src 'none' zorunlu (object/embed yasağı)");
  assert.match(csp, /base-uri 'none'/, "base-uri 'none' zorunlu (<base> yasağı)");
  assert.match(csp, /form-action 'none'/, "form-action 'none' zorunlu");
  assert.match(csp, /default-src 'self' data: blob:/, "default-src kısıtlı olmalı");
  // Puter.js dinamik yüklenir (src/os/ai.ts) — script-src'e açıkça eklenmeli.
  assert.match(csp, /script-src[^;]*https:\/\/js\.puter\.com/, "puter.js script-src'te yok");
  // Ana uygulama kodunda eval/new Function YOK (buildkit'teki eval Python
  // betiği ve forge prompt metnidir) → unsafe-eval verilmez.
  assert.doesNotMatch(csp, /unsafe-eval/, "unsafe-eval verilmemeli");
  // Dürüst sınır: meta CSP header'sızdır — frame-ancestors meta'da çalışmaz.
  assert.doesNotMatch(csp, /frame-ancestors/, "frame-ancestors meta'da etkisizdir, konulmamalı");
});
