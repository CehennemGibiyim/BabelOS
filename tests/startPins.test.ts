import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_DOCK_PINNED, DEFAULT_START_PINNED, resolvePinnedApps, resolveStartPinned, togglePinnedApp, toggleStartPin } from "../src/os/startPins";

const KNOWN = [...DEFAULT_START_PINNED, "settings", "custom:ornek"];

test("resolveStartPinned: tanımsız liste varsayılanı verir", () => {
  assert.deepEqual(resolveStartPinned(undefined, KNOWN), [...DEFAULT_START_PINNED]);
});

test("resolveStartPinned: bilinmeyenler elenir, tekiller korunur, sıra değişmez", () => {
  assert.deepEqual(resolveStartPinned(["settings", "yok-boyle", "settings", "custom:ornek"], KNOWN), ["settings", "custom:ornek"]);
  assert.deepEqual(resolveStartPinned([], KNOWN), []);
});

test("toggleStartPin: yoksa sona ekler, varsa kaldırır", () => {
  const base = ["files", "browser"];
  assert.deepEqual(toggleStartPin(base, "settings"), ["files", "browser", "settings"]);
  assert.deepEqual(toggleStartPin(base, "files"), ["browser"]);
  assert.deepEqual(toggleStartPin(toggleStartPin(base, "settings"), "settings"), base);
});

test("bar sabitleri (dockPinnedApps): varsayılan ortak liste, geçiş aynı", () => {
  assert.deepEqual(resolvePinnedApps(undefined, KNOWN), [...DEFAULT_DOCK_PINNED]);
  assert.deepEqual(togglePinnedApp(["files"], "weather"), ["files", "weather"]);
  assert.deepEqual(togglePinnedApp(["files", "weather"], "weather"), ["files"]);
});
