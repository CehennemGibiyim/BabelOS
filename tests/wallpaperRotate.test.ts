import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { WALLPAPER_ROTATE_MINUTES, isWallpaperRotateMinutes, nextWallpaper } from "../src/os/wallpaperRotate.ts";

describe("nextWallpaper", () => {
  const ids = ["a", "b", "c"];

  it("sıradakini döndürür, sonda başa sarar", () => {
    assert.equal(nextWallpaper(ids, "a"), "b");
    assert.equal(nextWallpaper(ids, "b"), "c");
    assert.equal(nextWallpaper(ids, "c"), "a");
  });

  it("bilinmeyen mevcutta ilkine geçer", () => {
    assert.equal(nextWallpaper(ids, "yok"), "a");
    assert.equal(nextWallpaper(ids, ""), "a");
  });

  it("boş listede null döner", () => {
    assert.equal(nextWallpaper([], "a"), null);
  });
});

describe("WALLPAPER_ROTATE_MINUTES", () => {
  it("kapalı dahil beklenen seçenekleri taşır", () => {
    assert.deepEqual([...WALLPAPER_ROTATE_MINUTES], [0, 1, 5, 15, 60]);
  });

  it("isWallpaperRotateMinutes yalnız listedekileri kabul eder", () => {
    assert.equal(isWallpaperRotateMinutes(0), true);
    assert.equal(isWallpaperRotateMinutes(15), true);
    assert.equal(isWallpaperRotateMinutes(3), false);
    assert.equal(isWallpaperRotateMinutes("5"), false);
    assert.equal(isWallpaperRotateMinutes(undefined), false);
    assert.equal(isWallpaperRotateMinutes(null), false);
  });
});
