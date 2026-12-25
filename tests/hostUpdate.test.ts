import assert from "node:assert/strict";
import test from "node:test";
import { markNotifiedCheckedAt, normalizeBabeldUpdate, readNotifiedCheckedAt, shouldNotifyUpdate, type HostUpdateReport } from "../src/os/hostUpdate";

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

function report(partial: Partial<HostUpdateReport>): HostUpdateReport {
  return { available: true, checkedAt: 1798177328, upgradable: 3, timerEnabled: true, frequency: "daily", error: null, ...partial };
}

test("hostUpdate notify: yeni denetim + bekleyen paket bildirir", () => {
  assert.equal(shouldNotifyUpdate(report({}), 0), true);
  assert.equal(shouldNotifyUpdate(report({ checkedAt: 200 }), 100), true);
});

test("hostUpdate notify: aynı/eski denetim sessiz kalır", () => {
  assert.equal(shouldNotifyUpdate(report({ checkedAt: 100 }), 100), false);
  assert.equal(shouldNotifyUpdate(report({ checkedAt: 100 }), 200), false);
});

test("hostUpdate notify: paket yoksa ya da bilinmiyorsa bildirim yok", () => {
  assert.equal(shouldNotifyUpdate(report({ upgradable: 0 }), 0), false);
  assert.equal(shouldNotifyUpdate(report({ upgradable: null }), 0), false);
  assert.equal(shouldNotifyUpdate(report({ checkedAt: null }), 0), false);
  assert.equal(shouldNotifyUpdate(report({ available: false, error: "x" }), 0), false);
});

test("hostUpdate notified deposu: depolama yokken çökmez", () => {
  assert.equal(typeof readNotifiedCheckedAt(), "number");
  assert.ok(readNotifiedCheckedAt() >= 0);
  markNotifiedCheckedAt(123);
});

test("hostUpdate normalize: frequency ayrıştırması", () => {
  assert.equal(normalizeBabeldUpdate({ available: true, frequency: "6h" }).frequency, "6h");
  assert.equal(normalizeBabeldUpdate({ available: true, frequency: "weekly" }).frequency, "weekly");
  assert.equal(normalizeBabeldUpdate({ available: true, frequency: "off" }).frequency, "off");
  assert.equal(normalizeBabeldUpdate({ available: true, frequency: "daily" }).frequency, "daily");
  assert.equal(normalizeBabeldUpdate({ available: true, frequency: "monthly" }).frequency, "unknown");
  assert.equal(normalizeBabeldUpdate({ available: true }).frequency, "unknown");
  assert.equal(normalizeBabeldUpdate({ available: false, frequency: "daily" }).frequency, "unknown");
});
