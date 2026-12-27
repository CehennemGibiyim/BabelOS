import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { layoutRect, remainingRect, snappedLayoutOf, snapGroupMembers, type SnapRect, type SnapWindowLike } from "../src/os/snapLayouts.ts";

const area: SnapRect = { x: 6, y: 56, w: 1428, h: 700 };

describe("layoutRect", () => {
  it("yarılar tam ve boşluksuz bölünür", () => {
    const left = layoutRect("left", area);
    const right = layoutRect("right", area);
    assert.deepEqual(left, { x: 6, y: 56, w: 714, h: 700 });
    assert.equal(right.x + right.w, area.x + area.w);
    assert.equal(left.x + left.w, right.x, "orta çizgide boşluk/çakışma yok");
  });

  it("üçte birler kenarları kesintisiz böler", () => {
    const a = layoutRect("left-third", area);
    const b = layoutRect("center-third", area);
    const c = layoutRect("right-third", area);
    assert.equal(a.x, area.x);
    assert.equal(a.x + a.w, b.x);
    assert.equal(b.x + b.w, c.x);
    assert.equal(c.x + c.w, area.x + area.w);
    assert.equal(a.w + b.w + c.w, area.w);
  });

  it("çeyrekler iki eksende de böler", () => {
    const tl = layoutRect("top-left", area);
    const br = layoutRect("bottom-right", area);
    assert.deepEqual(tl, { x: 6, y: 56, w: 714, h: 350 });
    assert.equal(tl.x + tl.w, br.x);
    assert.equal(tl.y + tl.h, br.y);
    assert.equal(br.x + br.w, area.x + area.w);
    assert.equal(br.y + br.h, area.y + area.h);
  });

  it("tek boyutlu tuhaf genişliklerde taşma olmaz", () => {
    const odd: SnapRect = { x: 0, y: 0, w: 1001, h: 501 };
    const spans: Array<[SnapRect, SnapRect]> = [
      [layoutRect("left", odd), layoutRect("right", odd)],
      [layoutRect("left-third", odd), layoutRect("center-third", odd)],
    ];
    for (const [l, r] of spans) assert.equal(l.x + l.w, r.x);
    assert.equal(layoutRect("right", odd).x + layoutRect("right", odd).w, 1001);
    assert.equal(layoutRect("right-third", odd).x + layoutRect("right-third", odd).w, 1001);
    assert.equal(layoutRect("bottom-right", odd).y + layoutRect("bottom-right", odd).h, 501);
  });
});

describe("remainingRect", () => {
  it("yarım düzenlerde tamamlayıcı karşı yarıdır", () => {
    assert.deepEqual(remainingRect("left", area), layoutRect("right", area));
    assert.deepEqual(remainingRect("right", area), layoutRect("left", area));
  });

  it("uç üçte birlerde tamamlayıcı kalan iki dilimdir", () => {
    const rest = remainingRect("left-third", area);
    assert.ok(rest);
    assert.equal(rest!.x + rest!.w, area.x + area.w);
    assert.equal(rest!.w, area.w - layoutRect("left-third", area).w);
    const rest2 = remainingRect("right-third", area);
    assert.equal(rest2!.x, area.x);
    assert.equal(rest2!.x + rest2!.w, layoutRect("right-third", area).x);
  });

  it("orta üçte bir ve çeyreklerde tamamlama yoktur (L biçimli alan)", () => {
    assert.equal(remainingRect("center-third", area), null);
    assert.equal(remainingRect("top-left", area), null);
    assert.equal(remainingRect("bottom-right", area), null);
  });
});

describe("snappedLayoutOf", () => {
  it("düzen dikdörtgenini tanır ve serbest pencereyi tanımaz", () => {
    assert.equal(snappedLayoutOf(layoutRect("left", area), area), "left");
    assert.equal(snappedLayoutOf({ x: 100, y: 100, w: 800, h: 600 }, area), null);
  });

  it("Meta+Ok gibi birkaç piksel kayık dikdörtgeni de tanır", () => {
    const r = layoutRect("left", area);
    assert.equal(snappedLayoutOf({ ...r, x: r.x + 2 }, area), "left");
  });

  it("sağ yarı sol kenarı birkaç piksel kayıkken de tanınır", () => {
    const r = layoutRect("right", area);
    assert.equal(snappedLayoutOf({ ...r, x: r.x - 3 }, area), "right");
  });

  it("Meta+Ok sağ yarısının 8px kayması da tanınır", () => {
    const r = layoutRect("right", area);
    assert.equal(snappedLayoutOf({ ...r, x: r.x + 8 }, area), "right");
  });
});

describe("snapGroupMembers", () => {
  const win = (id: string, layout: Parameters<typeof layoutRect>[0], extra: Partial<SnapWindowLike> = {}): SnapWindowLike => ({
    id, ...layoutRect(layout, area), z: 1, workspace: 1, ...extra,
  });

  it("sürüklenmeyen serbest pencere yalnız kalır", () => {
    const wins = [win("a", "left"), { id: "b", x: 100, y: 100, w: 800, h: 600, z: 2, workspace: 1 }];
    assert.deepEqual(snapGroupMembers(wins, "b", area), ["b"]);
  });

  it("çakışmayan tutturulmuş pencereler grubu kurar", () => {
    const wins = [win("a", "left"), win("b", "right")];
    assert.deepEqual(new Set(snapGroupMembers(wins, "a", area)), new Set(["a", "b"]));
  });

  it("üst üste binen adaylardan öndeki kazanır", () => {
    const wins = [win("a", "left"), win("b", "right", { z: 3 }), win("c", "right", { z: 1 })];
    assert.deepEqual(new Set(snapGroupMembers(wins, "a", area)), new Set(["a", "b"]));
  });

  it("büyütülmüş ya da farklı çalışma alanındaki pencereler katılmaz", () => {
    const wins = [
      win("a", "left"),
      win("b", "right", { maximized: true }),
      win("c", "top-left", { workspace: 2 }),
    ];
    assert.deepEqual(snapGroupMembers(wins, "a", area), ["a"]);
  });

  it("çakışan aynı yuva iki kez gruba girmez", () => {
    const wins = [win("a", "left"), win("b", "left", { z: 5 })];
    assert.deepEqual(snapGroupMembers(wins, "a", area), ["a"]);
  });
});
