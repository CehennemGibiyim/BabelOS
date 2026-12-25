import assert from "node:assert/strict";
import test from "node:test";
import { thumbnailScale } from "../src/ui/windowThumbnail";

test("thumbnailScale: çip genişliği / doğal genişlik", () => {
  assert.equal(thumbnailScale(160, 800), 0.2);
  assert.equal(thumbnailScale(320, 320), 1);
  assert.equal(thumbnailScale(100, 50), 2);
});

test("thumbnailScale: geçersiz boyutlarda 0 (klon yapılmaz)", () => {
  assert.equal(thumbnailScale(0, 800), 0);
  assert.equal(thumbnailScale(160, 0), 0);
  assert.equal(thumbnailScale(-5, 800), 0);
  assert.equal(thumbnailScale(160, Number.NaN), 0);
});
