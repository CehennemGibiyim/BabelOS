import test from "node:test";
import assert from "node:assert/strict";
import { KB_LAYOUT_CHOICES, layoutFor } from "../src/os/kbLayout";

test("kbLayout: bilinen diller xkb düzenine eşlenir, bilinmeyen us'a düşer", () => {
  assert.equal(layoutFor("tr"), "tr");
  assert.equal(layoutFor("en"), "us");
  assert.equal(layoutFor("de"), "de");
  assert.equal(layoutFor("fr"), "fr");
  assert.equal(layoutFor("ru"), "ru");
  assert.equal(layoutFor("he"), "il");
  assert.equal(layoutFor("th"), "th");
  assert.equal(layoutFor("fa"), "ir");
  assert.equal(layoutFor("ja"), "jp");
  assert.equal(layoutFor("ko"), "kr");
  assert.equal(layoutFor("pl"), "pl");
  assert.equal(layoutFor("uk"), "ua");
  assert.equal(layoutFor("el"), "gr");
  assert.equal(layoutFor("ar"), "ara");
  assert.equal(layoutFor("zz"), "us");
  assert.equal(layoutFor(""), "us");
});

test("kbLayout: seçim listesi geçerli, benzersiz xkb kodları içerir", () => {
  assert.ok(KB_LAYOUT_CHOICES.length >= 25);
  const codes = new Set<string>();
  for (const c of KB_LAYOUT_CHOICES) {
    assert.match(c.code, /^[a-z]{2,10}$/, `geçersiz kod: ${c.code}`);
    assert.ok(c.label.trim().length > 0, `boş etiket: ${c.code}`);
    assert.ok(!codes.has(c.code), `tekrar eden kod: ${c.code}`);
    codes.add(c.code);
  }
  assert.ok(codes.has("tr") && codes.has("us"));
});
