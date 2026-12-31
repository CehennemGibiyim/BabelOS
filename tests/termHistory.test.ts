import test from "node:test";
import assert from "node:assert/strict";
import { historyDown, historyUp, initialHistNav } from "../src/os/termHistory";

const hist = ["echo bir", "ls", "pwd"];

test("boş geçmişte gezinme girdiyi değiştirmez", () => {
  assert.deepEqual(historyUp([], initialHistNav, "taslak"), { nav: initialHistNav, value: "taslak" });
  assert.deepEqual(historyDown([], initialHistNav, "taslak"), { nav: initialHistNav, value: "taslak" });
});

test("ArrowUp en yeni kayda gider ve taslağı saklar", () => {
  const r = historyUp(hist, initialHistNav, "yarim");
  assert.equal(r.value, "pwd");
  assert.deepEqual(r.nav, { index: 2, draft: "yarim" });
});

test("üst üste ArrowUp en eski kayda dayanır", () => {
  const a = historyUp(hist, initialHistNav, "");
  const b = historyUp(hist, a.nav, a.value);
  const c = historyUp(hist, b.nav, b.value);
  const d = historyUp(hist, c.nav, c.value);
  assert.equal(b.value, "ls");
  assert.equal(c.value, "echo bir");
  assert.equal(d.value, "echo bir");
  assert.equal(d.nav.index, 0);
});

test("ArrowDown en yeni kayda döner, sonra taslağı geri yükler", () => {
  const a = historyUp(hist, initialHistNav, "yarim taslak");
  const b = historyDown(hist, a.nav, a.value);
  assert.equal(b.value, "yarim taslak");
  assert.deepEqual(b.nav, { index: -1, draft: "" });
});

test("canlı satırdayken ArrowDown girdiyi silmez", () => {
  const r = historyDown(hist, initialHistNav, "yazılan emek");
  assert.equal(r.value, "yazılan emek");
  assert.deepEqual(r.nav, initialHistNav);
});

test("boş taslak da sadakatle geri yüklenir", () => {
  const a = historyUp(hist, initialHistNav, "");
  const b = historyDown(hist, a.nav, a.value);
  assert.equal(b.value, "");
});
