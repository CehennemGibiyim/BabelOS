import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_PACKAGE_BYTES,
  createPackage,
  installedId,
  packageFileName,
  packageIdFrom,
  parsePackage,
  serializePackage,
  toCustomApp,
  validatePackage,
} from "../src/os/appPackage";

const html = '<!doctype html><html><body><h1>Deneme</h1><script>document.title="ok"</script></body></html>';

test("a valid package round-trips through serialize/parse", () => {
  const made = createPackage({ name: "Deneme Aracı", html, desc: "test", provider: "test" });
  assert.equal(made.ok, true);
  const text = serializePackage(made.app!);
  const back = parsePackage(text);
  assert.deepEqual(back.app, made.app);
  assert.equal(back.app!.shortcut, true);
  assert.equal(packageFileName(back.app!), `${back.app!.id}.bapp`);
});

test("non-packages and bad JSON are rejected with distinct codes", () => {
  assert.equal(parsePackage("not json").error?.code, "json");
  assert.equal(validatePackage([]).error?.code, "json");
  assert.equal(validatePackage({ format: "zip" }).error?.code, "format");
  assert.equal(validatePackage({ format: "babelos.app", version: 99, id: "x", name: "x", html }).error?.code, "version");
  assert.equal(validatePackage({ format: "babelos.app", version: 1, id: "X!", name: "x", html }).error?.code, "fields");
  assert.equal(validatePackage({ format: "babelos.app", version: 1, id: "ok", name: "", html }).error?.code, "fields");
  assert.equal(validatePackage({ format: "babelos.app", version: 1, id: "ok", name: "x", html: "   " }).error?.code, "fields");
});

test("packages cannot pull remote code or frame other pages", () => {
  for (const bad of [
    '<script src="https://evil.example/x.js"></script>',
    '<iframe src="https://example.com"></iframe>',
    '<object data="x"></object>',
    '<embed src="x">',
    '<base href="https://example.com/">',
    '<link rel="stylesheet" href="https://example.com/a.css">',
  ]) {
    const r = validatePackage({ format: "babelos.app", version: 1, id: "kutu", name: "Kutu", html: bad });
    assert.equal(r.ok, false, bad);
    assert.equal(r.error?.code, "script", bad);
  }
});

test("oversized packages and long names are rejected", () => {
  const big = "x".repeat(MAX_PACKAGE_BYTES + 1);
  assert.equal(validatePackage({ format: "babelos.app", version: 1, id: "buyuk", name: "Büyük", html: big }).error?.code, "size");
  const longName = createPackage({ name: "a".repeat(120), html });
  assert.equal(longName.ok, true);
  assert.equal(longName.app!.name.length, 48);
});

test("ids are slugged from Turkish names and never collide", () => {
  assert.equal(packageIdFrom("Çok Güzel Uygulama"), "cok-guzel-uygulama");
  assert.match(packageIdFrom("ü"), /^app-[a-z0-9]+$/);
  const taken = new Set(["notlar"]);
  const app = createPackage({ id: "notlar", name: "Notlar", html }).app!;
  const id = installedId(app, (candidate) => taken.has(candidate));
  assert.equal(id, "notlar-2");
  const custom = toCustomApp(app, id, 42);
  assert.equal(custom.id, "notlar-2");
  assert.equal(custom.source, "package");
  assert.equal(custom.shortcut, true);
});
