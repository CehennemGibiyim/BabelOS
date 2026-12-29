import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { idsInRubber, nearestIconInDirection, rectIntersectsRubber, rubberRect, toggleInSet } from "../src/os/desktopSelection.ts";

describe("rubberRect", () => {
  it("ters yönde sürüklemede de normalleştirir", () => {
    assert.deepEqual(rubberRect(200, 150, 50, 300), { left: 50, top: 150, right: 200, bottom: 300 });
  });

  it("ileriye sürüklemede aynı dikdörtgeni verir", () => {
    assert.deepEqual(rubberRect(50, 300, 200, 150), { left: 50, top: 150, right: 200, bottom: 300 });
  });
});

describe("rectIntersectsRubber", () => {
  const rubber = { left: 100, top: 100, right: 300, bottom: 300 };

  it("tamamen içindeki dikdörtgeni yakalar", () => {
    assert.equal(rectIntersectsRubber({ x: 150, y: 150, w: 50, h: 50 }, rubber), true);
  });

  it("kısmen kesişeni de yakalar", () => {
    assert.equal(rectIntersectsRubber({ x: 280, y: 280, w: 50, h: 50 }, rubber), true);
  });

  it("yalnız kenara değeni yakalamaz", () => {
    assert.equal(rectIntersectsRubber({ x: 300, y: 150, w: 50, h: 50 }, rubber), false);
    assert.equal(rectIntersectsRubber({ x: 150, y: 300, w: 50, h: 50 }, rubber), false);
  });

  it("uzaktaki dikdörtgeni yakalamaz", () => {
    assert.equal(rectIntersectsRubber({ x: 400, y: 400, w: 50, h: 50 }, rubber), false);
  });
});

describe("idsInRubber", () => {
  const items = [
    { id: "a", rect: { x: 110, y: 110, w: 60, h: 60 } },
    { id: "b", rect: { x: 500, y: 110, w: 60, h: 60 } },
    { id: "c", rect: { x: 180, y: 500, w: 60, h: 60 } },
  ];

  it("kesişenlerin kimliklerini sırayla döner", () => {
    assert.deepEqual(idsInRubber(items, { left: 100, top: 100, right: 300, bottom: 300 }), ["a"]);
    assert.deepEqual(idsInRubber(items, { left: 0, top: 0, right: 1000, bottom: 1000 }), ["a", "b", "c"]);
    assert.deepEqual(idsInRubber(items, { left: 900, top: 900, right: 1000, bottom: 1000 }), []);
  });
});

describe("nearestIconInDirection", () => {
  // İki sütunlu tipik dizilim (grid-auto-flow: column).
  const items = [
    { id: "a", cx: 50, cy: 50 },
    { id: "b", cx: 50, cy: 150 },
    { id: "c", cx: 50, cy: 250 },
    { id: "d", cx: 170, cy: 50 },
    { id: "e", cx: 170, cy: 150 },
  ];

  it("aşağı/yukarı aynı sütunda ilerler", () => {
    assert.equal(nearestIconInDirection(items, "a", "down"), "b");
    assert.equal(nearestIconInDirection(items, "b", "down"), "c");
    assert.equal(nearestIconInDirection(items, "b", "up"), "a");
  });

  it("sağ/sol aynı satırdaki komşuyu bulur", () => {
    assert.equal(nearestIconInDirection(items, "a", "right"), "d");
    assert.equal(nearestIconInDirection(items, "e", "left"), "b");
  });

  it("sınırda komşu yoksa null döner", () => {
    assert.equal(nearestIconInDirection(items, "a", "up"), null);
    assert.equal(nearestIconInDirection(items, "c", "down"), null);
    assert.equal(nearestIconInDirection(items, "c", "right"), "e");
  });

  it("bilinmeyen kimlikte null döner", () => {
    assert.equal(nearestIconInDirection(items, "yok", "down"), null);
  });
});

describe("toggleInSet", () => {
  it("yoksa ekler, varsa çıkarır ve özgün kümeyi bozmaz", () => {
    const base = new Set(["a"]);
    const added = toggleInSet(base, "b");
    assert.deepEqual(added, new Set(["a", "b"]));
    assert.deepEqual(toggleInSet(added, "a"), new Set(["b"]));
    assert.deepEqual(base, new Set(["a"]));
  });
});
