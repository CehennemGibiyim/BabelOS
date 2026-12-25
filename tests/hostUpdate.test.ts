import assert from "node:assert/strict";
import test from "node:test";
import { normalizeBabeldUpdate } from "../src/os/hostUpdate";

test("hostUpdate normalize: bozuk yükler kapalı rapora düşer", () => {
  for (const bad of [null, undefined, 42, "nope", [], true]) {
    const r = normalizeBabeldUpdate(bad);
    assert.equal(r.available, false);
    assert.equal(r.checkedAt, null);
    assert.equal(r.upgradable, null);
    assert.equal(r.timerEnabled, false);
  }
});

test("hostUpdate normalize: geçerli rapor aynen kalır", () => {
  const r = normalizeBabeldUpdate({ available: true, checkedAt: 1798177328.9, upgradable: 3, timerEnabled: true, error: null });
  assert.equal(r.available, true);
  assert.equal(r.checkedAt, 1798177328);
  assert.equal(r.upgradable, 3);
  assert.equal(r.timerEnabled, true);
  assert.equal(r.error, null);
});

test("hostUpdate normalize: upgradable 0 korunur, negatif null olur", () => {
  assert.equal(normalizeBabeldUpdate({ available: true, upgradable: 0 }).upgradable, 0);
  assert.equal(normalizeBabeldUpdate({ available: true, upgradable: -1 }).upgradable, null);
  assert.equal(normalizeBabeldUpdate({ available: true, upgradable: "3" }).upgradable, null);
});

test("hostUpdate normalize: kullanılamaz araçta alanlar gizlenir", () => {
  const r = normalizeBabeldUpdate({ available: false, checkedAt: 5, upgradable: 9, timerEnabled: true, error: "babelos-update bulunamadı" });
  assert.equal(r.available, false);
  assert.equal(r.checkedAt, null);
  assert.equal(r.upgradable, null);
  assert.equal(r.timerEnabled, false);
  assert.equal(r.error, "babelos-update bulunamadı");
});

test("hostUpdate normalize: checkedAt 0/negatif/bool geçersiz", () => {
  assert.equal(normalizeBabeldUpdate({ available: true, checkedAt: 0 }).checkedAt, null);
  assert.equal(normalizeBabeldUpdate({ available: true, checkedAt: -5 }).checkedAt, null);
  assert.equal(normalizeBabeldUpdate({ available: true, checkedAt: true }).checkedAt, null);
});
