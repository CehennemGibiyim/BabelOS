import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { compareFileEntries, entrySize } from "../src/os/fileSort.ts";
import type { FSNode } from "../src/os/types.ts";

const file = (name: string, content = "", modified = 0): FSNode => ({ name, type: "file", content, modified });
const dir = (name: string, children: Record<string, FSNode> = {}, modified = 0): FSNode => ({ name, type: "dir", children, modified });
const sortedNames = (nodes: FSNode[], mode: Parameters<typeof compareFileEntries>[2]) =>
  [...nodes].sort((a, b) => compareFileEntries(a, b, mode, "tr")).map((n) => n.name);

describe("entrySize", () => {
  it("dosya içerik uzunluğu, klasör alt ağaç toplamıdır", () => {
    assert.equal(entrySize(file("a.txt", "merhaba")), 7);
    assert.equal(entrySize(file("a.txt")), 0);
    const d = dir("k", { "x.txt": file("x.txt", "1234"), "y.txt": file("y.txt", "12") });
    assert.equal(entrySize(d), 6);
  });
});

describe("compareFileEntries size", () => {
  it("büyükten küçüğe sıralar", () => {
    const nodes = [file("kucuk.txt", "ab"), file("buyuk.txt", "abcdefghij"), file("orta.txt", "abcd")];
    assert.deepEqual(sortedNames(nodes, "size"), ["buyuk.txt", "orta.txt", "kucuk.txt"]);
  });

  it("klasörler her zaman önce gelir ve kendi içinde boyuta göre sıralanır", () => {
    const nodes = [
      file("dev-dosya.txt", "x".repeat(100)),
      dir("kucuk-klasor", { "a.txt": file("a.txt", "ab") }),
      dir("buyuk-klasor", { "b.txt": file("b.txt", "abcdefghij") }),
    ];
    assert.deepEqual(sortedNames(nodes, "size"), ["buyuk-klasor", "kucuk-klasor", "dev-dosya.txt"]);
  });

  it("eşit boyutta ada döner", () => {
    const nodes = [file("zeta.txt", "ab"), file("alfa.txt", "cd")];
    assert.deepEqual(sortedNames(nodes, "size"), ["alfa.txt", "zeta.txt"]);
  });
});

describe("compareFileEntries diğer ölçütler", () => {
  it("klasörler ad ölçütlerinde de öndedir", () => {
    const nodes = [file("alfa.txt", "x"), dir("zeta-klasor")];
    assert.deepEqual(sortedNames(nodes, "nameAsc"), ["zeta-klasor", "alfa.txt"]);
    assert.deepEqual(sortedNames(nodes, "nameDesc"), ["zeta-klasor", "alfa.txt"]);
  });

  it("modified yeniyi önce sıralar", () => {
    const nodes = [file("eski.txt", "", 100), file("yeni.txt", "", 300), file("orta.txt", "", 200)];
    assert.deepEqual(sortedNames(nodes, "modified"), ["yeni.txt", "orta.txt", "eski.txt"]);
  });

  it("type uzantıya göre, sonra ada sıralar", () => {
    const nodes = [file("b.txt"), file("a.md"), file("c.txt")];
    assert.deepEqual(sortedNames(nodes, "type"), ["a.md", "b.txt", "c.txt"]);
  });
});
