import assert from "node:assert/strict";
import test from "node:test";
import { activeAfterRemoval, highlightTitleParts, moveNavIndex, normalizeSearchText, renumberWorkspacesAfterRemoval, windowTitleMatches, workspaceCardRects, workspaceDigitFromCode, workspaceDisplayName } from "../src/os/workspaceCards";
import type { WindowState } from "../src/os/types";

function win(partial: Partial<WindowState> & { id: string }): WindowState {
  return {
    pid: 1, appId: "files", title: partial.id, icon: "📁",
    x: 0, y: 0, w: 400, h: 300, z: 1, minimized: false, maximized: false,
    ...partial,
  };
}

test("workspaceCards: yalnız istenen alanı döndürür, tanımsız alan 1 sayılır", () => {
  const rects = workspaceCardRects([
    win({ id: "a" }),
    win({ id: "b", workspace: 2 }),
    win({ id: "c", workspace: 1 }),
  ], 1, 1000, 500);
  assert.deepEqual(rects.map((r) => r.id), ["a", "c"]);
});

test("workspaceCards: konum/boyut yüzdeleri ekran oranına göre", () => {
  const [r] = workspaceCardRects([win({ id: "a", x: 100, y: 50, w: 400, h: 250 })], 1, 1000, 500);
  assert.deepEqual(r, { id: "a", left: 10, top: 10, width: 40, height: 50 });
});

test("workspaceCards: taşan pencere karta kenetlenir", () => {
  const [r] = workspaceCardRects([win({ id: "a", x: 900, y: 450, w: 400, h: 250 })], 1, 1000, 500);
  assert.equal(r.left, 90);
  assert.equal(r.width, 10);
  assert.equal(r.top, 90);
  assert.equal(r.height, 10);
});

test("workspaceCards: negatif ve küçük pencereler görünür kalır", () => {
  const [r] = workspaceCardRects([win({ id: "a", x: -200, y: -100, w: 10, h: 10 })], 1, 1000, 500);
  assert.equal(r.left, 0);
  assert.equal(r.top, 0);
  assert.equal(r.width, 3);
  assert.equal(r.height, 3);
});

test("workspaceCards: büyütülmüş pencere kartı tam kaplar", () => {
  const [r] = workspaceCardRects([win({ id: "a", x: 300, y: 200, w: 10, h: 10, maximized: true })], 1, 1000, 500);
  assert.deepEqual(r, { id: "a", left: 0, top: 0, width: 100, height: 100 });
});

test("workspaceCards: sonuç z sırasıyla (alttan üste)", () => {
  const rects = workspaceCardRects([
    win({ id: "top", z: 9 }),
    win({ id: "bottom", z: 2 }),
    win({ id: "mid", z: 5 }),
  ], 1, 1000, 500);
  assert.deepEqual(rects.map((r) => r.id), ["bottom", "mid", "top"]);
});

test("moveNavIndex: ileri/geri ve uçlarda sarma", () => {
  assert.equal(moveNavIndex(0, 3, 1), 1);
  assert.equal(moveNavIndex(2, 3, 1), 0);
  assert.equal(moveNavIndex(0, 3, -1), 2);
  assert.equal(moveNavIndex(1, 1, 1), 0);
});

test("moveNavIndex: odak listede değilse yöne göre baş/son", () => {
  assert.equal(moveNavIndex(-1, 3, 1), 0);
  assert.equal(moveNavIndex(-1, 3, -1), 2);
  assert.equal(moveNavIndex(99, 3, 1), 0);
});

test("moveNavIndex: boş listede -1", () => {
  assert.equal(moveNavIndex(0, 0, 1), -1);
  assert.equal(moveNavIndex(-1, 0, -1), -1);
});

test("workspaceCards: geçersiz ekran boyutunda boş sonuç", () => {
  assert.deepEqual(workspaceCardRects([win({ id: "a" })], 1, 0, 500), []);
  assert.deepEqual(workspaceCardRects([win({ id: "a" })], 1, 1000, -1), []);
});

test("normalizeSearchText: Türkçe İ/I harfleri doğru katlanır", () => {
  assert.equal(normalizeSearchText("İSTANBUL"), "istanbul");
  assert.equal(normalizeSearchText("IĞDIR"), "ığdır");
  assert.equal(normalizeSearchText("Dosyalar"), "dosyalar");
});

test("windowTitleMatches: harf duyarsız, boş terim eşleşir", () => {
  assert.equal(windowTitleMatches("Dosyalar", "dos"), true);
  assert.equal(windowTitleMatches("Dosyalar", "DOSYALAR"), true);
  assert.equal(windowTitleMatches("İstanbul", "istanbul"), true);
  assert.equal(windowTitleMatches("Iğdır", "ığd"), true);
  assert.equal(windowTitleMatches("Dosyalar", "ayar"), false);
  assert.equal(windowTitleMatches("Dosyalar", ""), true);
  assert.equal(windowTitleMatches("Dosyalar", "   "), true);
});

test("highlightTitleParts: parçalar başlığı geri kurar, eşleşme işaretli", () => {
  const parts = highlightTitleParts("Dosyalar", "dos");
  assert.equal(parts.map((p) => p.text).join(""), "Dosyalar");
  assert.deepEqual(parts.filter((p) => p.hit).map((p) => p.text), ["Dos"]);
  assert.deepEqual(highlightTitleParts("X", ""), [{ text: "X", hit: false }]);
  assert.deepEqual(highlightTitleParts("İst", "is").filter((p) => p.hit).map((p) => p.text), ["İs"]);
  assert.deepEqual(highlightTitleParts("Ayarlar", "zzz").filter((p) => p.hit), []);
});

test("renumberWorkspacesAfterRemoval: yalnız üstteki alanlar bir kayar", () => {
  const wins = [
    win({ id: "a", workspace: 1 }),
    win({ id: "b", workspace: 2 }),
    win({ id: "c", workspace: 3 }),
    win({ id: "d" }),
  ];
  assert.deepEqual(renumberWorkspacesAfterRemoval(wins, 2), [{ id: "c", workspace: 2 }]);
  assert.deepEqual(renumberWorkspacesAfterRemoval(wins, 1), [
    { id: "b", workspace: 1 },
    { id: "c", workspace: 2 },
  ]);
  assert.deepEqual(renumberWorkspacesAfterRemoval(wins, 3), []);
});

test("activeAfterRemoval: üstündeyse azalır, kaldırılanın kendisiyse yerine geçer", () => {
  assert.equal(activeAfterRemoval(1, 2, 3), 1);
  assert.equal(activeAfterRemoval(3, 2, 3), 2);
  assert.equal(activeAfterRemoval(2, 2, 3), 2);
  assert.equal(activeAfterRemoval(3, 3, 3), 2);
  assert.equal(activeAfterRemoval(1, 1, 2), 1);
  assert.equal(activeAfterRemoval(2, 1, 2), 1);
});

test("workspaceDigitFromCode: Digit/Numpad 1-4 ayrıştırır, gerisini null yapar", () => {
  assert.equal(workspaceDigitFromCode("Digit1"), 1);
  assert.equal(workspaceDigitFromCode("Digit4"), 4);
  assert.equal(workspaceDigitFromCode("Numpad2"), 2);
  assert.equal(workspaceDigitFromCode("Digit5"), null);
  assert.equal(workspaceDigitFromCode("Digit0"), null);
  assert.equal(workspaceDigitFromCode("KeyA"), null);
  assert.equal(workspaceDigitFromCode("Tab"), null);
  assert.equal(workspaceDigitFromCode(""), null);
});

test("workspaceDisplayName: özel ad kırpılarak döner, yoksa null", () => {
  assert.equal(workspaceDisplayName(undefined, 1), null);
  assert.equal(workspaceDisplayName([], 1), null);
  assert.equal(workspaceDisplayName(["Oyun"], 1), "Oyun");
  assert.equal(workspaceDisplayName(["  İş  "], 1), "İş");
  assert.equal(workspaceDisplayName(["", "Kod"], 2), "Kod");
  assert.equal(workspaceDisplayName(["", "Kod"], 1), null);
  assert.equal(workspaceDisplayName(["   "], 1), null);
  assert.equal(workspaceDisplayName(["Oyun"], 3), null);
});
