import assert from "node:assert/strict";
import test from "node:test";
import { switcherStartIndex, switcherWindowIds } from "../src/os/windowSwitcher";
import type { WindowState } from "../src/os/types";

function win(partial: Partial<WindowState> & { id: string }): WindowState {
  return {
    pid: 1, appId: "files", title: partial.id, icon: "📁",
    x: 0, y: 0, w: 400, h: 300, z: 1, minimized: false, maximized: false,
    ...partial,
  };
}

test("switcherWindowIds: z azalan — son odaklanan üstte, küçültülmüşler dahil", () => {
  const ids = switcherWindowIds([
    win({ id: "old", z: 1 }),
    win({ id: "new", z: 9 }),
    win({ id: "mid", z: 5, minimized: true }),
  ]);
  assert.deepEqual(ids, ["new", "mid", "old"]);
  assert.deepEqual(switcherWindowIds([]), []);
});

test("switcherStartIndex: ilk Tab bir öncekine, Shift+Tab en sonuncuya", () => {
  assert.equal(switcherStartIndex(3, 1), 1);
  assert.equal(switcherStartIndex(3, -1), 2);
  assert.equal(switcherStartIndex(2, 1), 1);
  assert.equal(switcherStartIndex(2, -1), 1);
});

test("switcherStartIndex: iki pencereden azsa geçiş açılmaz", () => {
  assert.equal(switcherStartIndex(1, 1), -1);
  assert.equal(switcherStartIndex(0, 1), -1);
  assert.equal(switcherStartIndex(1, -1), -1);
});
