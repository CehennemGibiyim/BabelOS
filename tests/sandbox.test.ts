import test from "node:test";
import assert from "node:assert/strict";
import { previewHTML, runJS, withAppCSP } from "../src/os/sandbox";

test("sandbox accepts messages only from its own frame and limits output", async () => {
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;
  const source = {};
  const other = {};
  let handler: ((event: unknown) => void) | undefined;
  let removed = false;
  const frame = { style: { cssText: "" }, setAttribute() {}, contentWindow: source, srcdoc: "", remove() { removed = true; } };
  Object.assign(globalThis, {
    window: { addEventListener(_event: string, fn: typeof handler) { handler = fn; }, removeEventListener() { handler = undefined; } },
    document: { createElement() { return frame; }, body: { appendChild() {} } },
  });
  const send = (origin: object, data: object) => handler?.({ source: origin, data });
  try {
    const result = runJS("console.log('ok')", 1000);
    assert.match(frame.srcdoc, /Content-Security-Policy/);
    assert.match(frame.srcdoc, /connect-src 'none'/);
    assert.match(frame.srcdoc, /default-src 'none'/);
    send(other, { __babel: true, type: "done" });
    send(other, { __babel: true, level: "error", text: "forged" });
    send(source, { __babel: true, level: "invalid", text: "bad" });
    send(source, { __babel: true, level: "log", text: "a".repeat(10001) });
    for (let i = 1; i < 501; i++) send(source, { __babel: true, level: "log", text: "line" });
    const res = await result;
    assert.equal(res.ok, false);
    assert.equal(res.error, "output limit");
    assert.equal(res.output.length, 501);
    assert.equal(res.output[0].text.length, 10000);
    assert.equal(removed, true);
    assert.equal(handler, undefined);
  } finally { Object.assign(globalThis, { window: originalWindow, document: originalDocument }); }
});

test("sandbox completes normally for its own frame", async () => {
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;
  const source = {};
  let handler: ((event: unknown) => void) | undefined;
  Object.assign(globalThis, {
    window: { addEventListener(_event: string, fn: typeof handler) { handler = fn; }, removeEventListener() {} },
    document: { createElement() { return { style: {}, setAttribute() {}, contentWindow: source, remove() {}, srcdoc: "" }; }, body: { appendChild() {} } },
  });
  try {
    const result = runJS("1 + 1");
    handler?.({ source, data: { __babel: true, level: "log", text: "2" } });
    handler?.({ source, data: { __babel: true, type: "done" } });
    const res = await result;
    assert.equal(res.ok, true);
    assert.equal(res.output[0].text, "2");
  } finally { Object.assign(globalThis, { window: originalWindow, document: originalDocument }); }
});


test("HTML preview policy precedes user scripts even before a head tag", () => {
  const doc = previewHTML(`<!DOCTYPE html><script>fetch('https://example.invalid')</script><head><title>Example</title></head>`);
  assert.ok(doc.indexOf("Content-Security-Policy") < doc.indexOf("fetch('https://example.invalid')"));
  assert.match(doc, /connect-src 'none'/);
  assert.match(doc, /form-action 'none'/);
  assert.match(doc, /img-src data: blob:/);
  assert.equal((doc.match(/<!doctype html>/ig) ?? []).length, 1);
});

test("app CSP keeps inline scripts but closes eval and the network", () => {
  const doc = previewHTML("<script>1</script>");
  assert.ok(!doc.includes("unsafe-eval"));
  assert.match(doc, /script-src 'unsafe-inline'/);
  assert.match(doc, /connect-src 'none'/);
});

test("withAppCSP prefixes the policy exactly once before any user HTML", () => {
  const out = withAppCSP(
    '<!doctype html><html><head><script src="https://evil.example/x.js"></script></head><body>merhaba</body></html>',
  );
  assert.equal((out.match(/<!doctype html>/gi) ?? []).length, 1);
  assert.ok(out.indexOf("Content-Security-Policy") < out.indexOf("<html>"));
  assert.ok(out.indexOf("Content-Security-Policy") < out.indexOf('src="https://evil.example/x.js"'));
  assert.ok(out.includes("merhaba"));
  assert.ok(!out.includes("unsafe-eval"));
  assert.match(out, /connect-src 'none'/);
});
