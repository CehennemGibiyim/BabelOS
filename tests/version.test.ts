import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import pkg from "../package.json" with { type: "json" };

// Arayüz ve ISO kiti sürümü elle yazar; yayın etiketi package.json'a göre denetlenir.
const PRODUCT = /(?:BabelOS(?: Live ISO)? |babel-kernel |babel-shell |babelos-|babel-|iso_version="|VERSION\s*\?=\s*|VERSION=")v?(\d+\.\d+\.\d+)/g;

test("elle yazılmış ürün sürümleri package.json ile aynı", () => {
  const files = ["e2e/bootShowcase.spec.ts", ...readdirSync("src", { recursive: true, encoding: "utf8" })
    .filter((path) => /\.tsx?$/.test(path)).map((path) => join("src", path))];
  const found = files.flatMap((path) => [...readFileSync(path, "utf8").matchAll(PRODUCT)]
    .map((match) => ({ path, version: match[1], text: match[0] })));
  assert.ok(found.length >= 40, `sürüm dizgileri bulunamadı (${found.length})`);
  assert.deepEqual(found.filter((hit) => hit.version !== pkg.version), []);
});
