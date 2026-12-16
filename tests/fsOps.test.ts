import { test } from "node:test";
import assert from "node:assert/strict";
import { copyInto, moveInto, mkdir, writeFile, listDir, normalize } from "../src/os/fs";
import type { FSNode } from "../src/os/types";

/* copyInto/moveInto — Windows tarzı sağ tık Kopyala/Taşı/Yapıştır temeli. */

function seed(): FSNode {
  let root: FSNode = { name: "/", type: "dir", children: {}, modified: 0 };
  root = mkdir(root, "/home/babel/proje").root;
  root = writeFile(root, "/home/babel/proje/not.md", "merhaba").root;
  root = writeFile(root, "/home/babel/belge.txt", "ilk").root;
  return root;
}

test("copyInto: dosya kopyalanır, çakışmada 'kopya' adı üretilir", () => {
  const root = seed();
  const r1 = copyInto(root, "/home/babel/belge.txt", "/home/babel/proje");
  assert.ok(r1.ok);
  const names = listDir(r1.root, "/home/babel/proje").map((n) => n.name);
  assert.ok(names.includes("belge.txt"), "kopya hedefte olmalı");
  assert.equal(listDir(r1.root, "/home/babel").some((n) => n.name === "belge.txt"), true, "kaynak durur");

  // Aynı hedefe tekrar → "belge - kopya.txt"
  const r2 = copyInto(r1.root, "/home/babel/belge.txt", "/home/babel/proje");
  assert.ok(r2.ok);
  assert.ok(listDir(r2.root, "/home/babel/proje").some((n) => n.name === "belge - kopya.txt"));

  // Üçüncü → "belge - kopya 2.txt"
  const r3 = copyInto(r2.root, "/home/babel/belge.txt", "/home/babel/proje");
  assert.ok(r3.ok);
  assert.ok(listDir(r3.root, "/home/babel/proje").some((n) => n.name === "belge - kopya 2.txt"));
});

test("copyInto: aynı klasöre kopyala serbest; kendine/altına kopya engelli", () => {
  const root = seed();
  // Aynı klasör: çakışma adıyla sonuçlanır (regresyon: CI filesContext).
  const same = copyInto(root, "/home/babel/belge.txt", "/home/babel");
  assert.ok(same.ok, "aynı klasöre kopyala engellenmemeli");
  assert.ok(listDir(same.root, "/home/babel").some((n) => n.name === "belge - kopya.txt"));

  // Kendi kendine.
  const self = copyInto(root, "/home/babel/proje", "/home/babel/proje");
  assert.ok(!self.ok);
  // Altına.
  const child = copyInto(root, "/home/babel/proje", "/home/babel/proje");
  assert.ok(!child.ok);
  // Klasörü kendi alt klasörüne.
  const deep = copyInto(root, "/home/babel/proje", "/home/babel/proje/alt");
  assert.ok(!deep.ok);
});

test("copyInto: klasör recursive kopyalanır", () => {
  const root = seed();
  const r = copyInto(root, "/home/babel/proje", "/home/babel");
  assert.ok(r.ok);
  const copied = listDir(r.root, "/home/babel").find((n) => n.name === "proje - kopya") ?? listDir(r.root, "/home/babel").find((n) => n.name === "proje");
  assert.ok(copied, "klasör kopyası olmalı");
  const inner = listDir(r.root, normalize(`/home/babel/${copied!.name}`)).map((n) => n.name);
  assert.ok(inner.includes("not.md"), "içerik recursive kopyalanmalı");
});

test("moveInto: kaynak gider, hedefe geçer", () => {
  const root = seed();
  const r = moveInto(root, "/home/babel/belge.txt", "/home/babel/proje");
  assert.ok(r.ok);
  assert.equal(listDir(r.root, "/home/babel").some((n) => n.name === "belge.txt"), false, "kaynak taşındı");
  assert.ok(listDir(r.root, "/home/babel/proje").some((n) => n.name === "belge.txt"), "hedefte olmalı");
  // Taşıma hedefi kendisi olamaz.
  const bad = moveInto(root, "/home/babel/proje", "/home/babel/proje");
  assert.ok(!bad.ok);
});
