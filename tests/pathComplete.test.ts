import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { completePath } from "../src/os/pathComplete.ts";
import { dir, file } from "../src/os/fs.ts";

const root = dir("/", {
  home: dir("home", {
    babel: dir("babel", {
      Belgeler: dir("Belgeler", {
        "hosgeldin.md": file("hosgeldin.md", "x"),
        "ornek.pdf": file("ornek.pdf", "y"),
      }),
      Projeler: dir("Projeler", { "merhaba.js": file("merhaba.js") }),
      ".babel": dir(".babel", { "config.json": file("config.json") }),
    }),
  }),
});

describe("completePath", () => {
  it("tek eşleşmede tam adı verir, klasöre eğik çizgi ekler", () => {
    assert.equal(completePath(root, "/home/babel", "Bel"), "Belgeler/");
    assert.equal(completePath(root, "/home/babel", "Projeler/mer"), "Projeler/merhaba.js");
  });

  it("mutlak yolu tamamlar", () => {
    assert.equal(completePath(root, "/home/babel", "/home/babel/Belgeler/hos"), "/home/babel/Belgeler/hosgeldin.md");
  });

  it("birden çok eşleşmede ortak öneki, uzunsa verir", () => {
    // Tek eşleşme ("ho" → hosgeldin.md) tam adı verir.
    assert.equal(completePath(root, "/home/babel", "Belgeler/ho"), "Belgeler/hosgeldin.md");
    const root2 = dir("/", {
      d: dir("d", { "panel-a.html": file("panel-a.html"), "panel-b.html": file("panel-b.html") }),
    });
    assert.equal(completePath(root2, "/d", "pan"), "panel-");
  });

  it("eşleşme yoksa ve dizin yoksa null döner", () => {
    assert.equal(completePath(root, "/home/babel", "zzz"), null);
    assert.equal(completePath(root, "/home/babel", "yok-boyle/xyz"), null);
  });

  it("gizli girdileri taban noktayla başlamadıkça önermez", () => {
    assert.equal(completePath(root, "/home/babel", ".ba"), ".babel/");
    assert.equal(completePath(root, "/home/babel", "ba"), null);
  });

  it("büyük/küçük harf duyarsız eşleşir ama girdi adını korur", () => {
    assert.equal(completePath(root, "/home/babel", "bel"), "Belgeler/");
  });
});
