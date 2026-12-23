import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dir, file, seedDisk } from "../src/os/fs.ts";
import { buildFileEntries, fileOpenPath, scoreEntry, searchEntries, type SearchEntry } from "../src/os/searchIndex.ts";

const app = (title: string): SearchEntry => ({ kind: "app", id: "x", title, hint: "id" });
const f = (path: string): SearchEntry => ({
  kind: "file",
  id: path,
  title: path.split("/").pop() ?? path,
  hint: path.slice(0, path.lastIndexOf("/")) || "/",
  isDir: false,
});

describe("scoreEntry", () => {
  it("başlık öneki kelime-başından üstündür", () => {
    assert.ok(scoreEntry("dosya", app("Dosyalar")) > scoreEntry("dosya", app("Masaüst Dosyaları")));
  });

  it("alt dize ipucu puanından üstündür", () => {
    assert.ok(scoreEntry("ayar", app("Xayarlar")) > scoreEntry("ayar", { ...app("Başka"), hint: "ayar" }));
  });

  it("her belirteç bulunmalı (çok kelimeli sorgu)", () => {
    assert.equal(scoreEntry("merhaba.js", app("merhaba.js")), 100);
    assert.equal(scoreEntry("merhaba yok", f("/home/babel/Projeler/merhaba.js")), 0);
  });

  it("Türkçe büyük harfler normalize olur (I→ı, İ→i)", () => {
    assert.ok(scoreEntry("IŞIK", app("ışık")) > 0);
    assert.ok(scoreEntry("İSTANBUL", app("istanbul")) > 0);
  });

  it("boş sorgu sıfır döner", () => {
    assert.equal(scoreEntry("  ", app("Dosyalar")), 0);
  });
});

describe("searchEntries", () => {
  it("kind gruplarına sınır uygular", () => {
    const many: SearchEntry[] = Array.from({ length: 10 }, (_, i) => ({
      kind: "file" as const, id: `/f${i}`, title: `dosya${i}`, hint: "/", isDir: false,
    }));
    const grouped = searchEntries(many, "dosya", { app: 0, file: 3, setting: 0 });
    assert.equal(grouped.file.length, 3);
  });

  it("boş sorguda tüm gruplar boş", () => {
    const grouped = searchEntries([f("/a.txt")], " ");
    assert.deepEqual(grouped, { app: [], file: [], setting: [] });
  });

  it("seed diskte bilinen dosyayı bulur", () => {
    const entries = buildFileEntries(seedDisk());
    const grouped = searchEntries(entries, "hosgeldin");
    assert.equal(grouped.file[0].id, "/home/babel/Belgeler/hosgeldin.md");
  });

  it("ayar sekmeleri başlıktan eşlenir", () => {
    const entries: SearchEntry[] = [
      { kind: "setting", id: "events", title: "Olay Görüntüleyici", hint: "Denetim Masası" },
      { kind: "setting", id: "devices", title: "Aygıt Yöneticisi", hint: "Denetim Masası" },
    ];
    const grouped = searchEntries(entries, "olay");
    assert.equal(grouped.setting[0].id, "events");
  });
});

describe("buildFileEntries / fileOpenPath", () => {
  it("dizinleri ve yolları doğru üretir", () => {
    const root = dir("/", { home: dir("home", { "babel": dir("babel", { "a.txt": file("a.txt") }) }) });
    const entries = buildFileEntries(root);
    const txt = entries.find(e => e.id === "/home/babel/a.txt");
    assert.ok(txt);
    assert.equal(txt!.isDir, false);
    assert.equal(fileOpenPath(txt!), "/home/babel");
    const d = entries.find(e => e.id === "/home/babel");
    assert.equal(d!.isDir, true);
    assert.equal(fileOpenPath(d!), "/home/babel");
  });

  it("max sınırına saygı duyar", () => {
    const entries = buildFileEntries(seedDisk(), 3);
    assert.equal(entries.length, 3);
  });
});
