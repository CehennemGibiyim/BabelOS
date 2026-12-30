import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isBookmarked, toggleBookmark } from "../src/os/bookmarks.ts";

describe("toggleBookmark", () => {
  it("yeni adresi başa ekler, tekilleştirir", () => {
    assert.deepEqual(toggleBookmark(undefined, "https://a.dev"), ["https://a.dev"]);
    assert.deepEqual(toggleBookmark(["https://a.dev"], "https://b.dev"), ["https://b.dev", "https://a.dev"]);
  });

  it("var olan adresi kaldırır", () => {
    assert.deepEqual(toggleBookmark(["https://b.dev", "https://a.dev"], "https://a.dev"), ["https://b.dev"]);
    assert.deepEqual(toggleBookmark(["https://a.dev"], "https://a.dev"), []);
  });

  it("boş adresi yoksayar ve girdiyi değiştirmez", () => {
    const list = ["https://a.dev"];
    assert.deepEqual(toggleBookmark(list, "  "), ["https://a.dev"]);
    assert.deepEqual(list, ["https://a.dev"]);
  });

  it("baştaki/sondaki boşlukları kırpar", () => {
    assert.deepEqual(toggleBookmark([], "  https://a.dev  "), ["https://a.dev"]);
    assert.equal(isBookmarked(["https://a.dev"], " https://a.dev "), true);
  });
});

describe("isBookmarked", () => {
  it("tam eşleşmede true, yoksa false", () => {
    assert.equal(isBookmarked(["https://a.dev"], "https://a.dev"), true);
    assert.equal(isBookmarked(["https://a.dev"], "https://b.dev"), false);
    assert.equal(isBookmarked(undefined, "https://a.dev"), false);
  });
});
