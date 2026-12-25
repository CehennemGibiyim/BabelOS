import assert from "node:assert/strict";
import test from "node:test";
import { MAX_RECENT_APPS, pushRecentApp } from "../src/os/recentApps";

test("pushRecentApp: yeni uygulama başa gelir", () => {
  assert.deepEqual(pushRecentApp([], "files"), ["files"]);
  assert.deepEqual(pushRecentApp(["files"], "settings"), ["settings", "files"]);
});

test("pushRecentApp: var olan uygulama başa taşınır, yinelenmez", () => {
  assert.deepEqual(pushRecentApp(["a", "b", "c"], "c"), ["c", "a", "b"]);
  assert.deepEqual(pushRecentApp(["custom:x", "files"], "custom:x"), ["custom:x", "files"]);
});

test("pushRecentApp: zaten baştaysa aynı dizi döner", () => {
  const list = ["files", "settings"];
  assert.equal(pushRecentApp(list, "files"), list);
});

test("pushRecentApp: boş kimlik listeyi değiştirmez", () => {
  const list = ["files"];
  assert.equal(pushRecentApp(list, ""), list);
});

test("pushRecentApp: liste sınıra kırpılır, en eskiler düşer", () => {
  let list: string[] = [];
  for (let i = 0; i < MAX_RECENT_APPS + 3; i++) list = pushRecentApp(list, `app-${i}`);
  assert.equal(list.length, MAX_RECENT_APPS);
  assert.equal(list[0], `app-${MAX_RECENT_APPS + 2}`);
  assert.equal(list[list.length - 1], "app-3");
});
