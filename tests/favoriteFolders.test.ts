import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { seedDisk } from "../src/os/fs.ts";
import {
  isFavoriteFolder,
  normalizeFavoriteFolders,
  resolveFavoriteFolders,
  toggleFavoriteFolder,
} from "../src/os/favoriteFolders.ts";

describe("toggleFavoriteFolder", () => {
  it("yoksa ekler, varsa çıkarır", () => {
    const withOne = toggleFavoriteFolder([], "/home/babel/Projeler");
    assert.deepEqual(withOne, ["/home/babel/Projeler"]);
    assert.deepEqual(toggleFavoriteFolder(withOne, "/home/babel/Projeler"), []);
  });

  it("tanımsız listede ekleme yapar; yollar normalize ve tekilleştirilir", () => {
    assert.deepEqual(toggleFavoriteFolder(undefined, "/home/babel/Projeler/"), ["/home/babel/Projeler"]);
    const dup = ["/home/babel/Projeler", "/home/babel//Projeler", "/home/babel/Belgeler"];
    assert.deepEqual(toggleFavoriteFolder(dup, "/home/babel/Gorseller"), [
      "/home/babel/Projeler",
      "/home/babel/Belgeler",
      "/home/babel/Gorseller",
    ]);
    assert.deepEqual(normalizeFavoriteFolders(["/a/../x", "/x", ""]), ["/x"]);
  });
});

describe("isFavoriteFolder", () => {
  it("normalize ederek eşleştirir", () => {
    assert.equal(isFavoriteFolder(["/home/babel/Projeler"], "/home/babel//Projeler/"), true);
    assert.equal(isFavoriteFolder(["/home/babel/Projeler"], "/home/babel/Belgeler"), false);
    assert.equal(isFavoriteFolder(undefined, "/x"), false);
  });
});

describe("resolveFavoriteFolders", () => {
  it("var olan dizinleri adlarıyla çözer; dosya ve olmayan yolları eler", () => {
    const root = seedDisk();
    const resolved = resolveFavoriteFolders(
      ["/home/babel/Projeler", "/home/babel/Belgeler/hosgeldin.md", "/yok/boyle", "/"],
      root,
    );
    assert.deepEqual(resolved, [
      { path: "/home/babel/Projeler", name: "Projeler" },
      { path: "/", name: "/" },
    ]);
  });

  it("boş/tanımsız listede boş döner", () => {
    assert.deepEqual(resolveFavoriteFolders(undefined, seedDisk()), []);
    assert.deepEqual(resolveFavoriteFolders([], seedDisk()), []);
  });
});
