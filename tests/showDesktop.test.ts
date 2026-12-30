import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hideableWindowIds, restorableWindowIds, type DesktopWindowLike } from "../src/os/showDesktop.ts";

const win = (id: string, workspace = 1, minimized = false): DesktopWindowLike => ({ id, workspace, minimized });

describe("hideableWindowIds", () => {
  it("yalnız etkin masaüstünün görünür pencerelerini gizler", () => {
    const wins = [win("a"), win("b", 1, true), win("c", 2), win("d")];
    assert.deepEqual(hideableWindowIds(wins, 1), ["a", "d"]);
    assert.deepEqual(hideableWindowIds(wins, 2), ["c"]);
  });

  it("workspace tanımsızsa 1. masaüstü sayar, pencere yoksa boş döner", () => {
    assert.deepEqual(hideableWindowIds([{ id: "x" }], 1), ["x"]);
    assert.deepEqual(hideableWindowIds([], 1), []);
  });
});

describe("restorableWindowIds", () => {
  it("kayıtlı ∩ hâlâ küçültülmüş pencereleri döndürür", () => {
    const wins = [win("a", 1, true), win("b", 1, false), win("c", 1, true)];
    assert.deepEqual(restorableWindowIds(wins, ["a", "b", "c"]), ["a", "c"]);
  });

  it("sonradan açılan ve kapatılmış pencereleri dışarıda bırakır", () => {
    const wins = [win("a", 1, true), win("yeni", 1, true)];
    assert.deepEqual(restorableWindowIds(wins, ["a", "kapatilan"]), ["a"]);
  });

  it("elle açılana dokunmaz (zaten görünür)", () => {
    const wins = [win("a", 1, false)];
    assert.deepEqual(restorableWindowIds(wins, ["a"]), []);
  });
});
