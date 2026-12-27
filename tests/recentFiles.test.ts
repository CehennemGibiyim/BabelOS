import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MAX_RECENT_FILES_PER_APP,
  pushRecentFile,
  recentFilesFor,
} from "../src/os/recentFiles.ts";

describe("pushRecentFile", () => {
  it("yeni öğeyi başa ekler; harita yoksa oluşturur", () => {
    const one = pushRecentFile(undefined, "files", "/apps");
    assert.deepEqual(one, { files: ["/apps"] });
    const two = pushRecentFile(one, "files", "/etc");
    assert.deepEqual(two.files, ["/etc", "/apps"]);
  });

  it("zaten listedeki öğeyi başa taşır (MRU)", () => {
    const start = pushRecentFile(pushRecentFile(undefined, "code", "/a.js"), "code", "/b.js");
    const moved = pushRecentFile(start, "code", "/a.js");
    assert.deepEqual(moved.code, ["/a.js", "/b.js"]);
  });

  it("zaten baştaki öğede aynı nesneyi döner (kayıt yok)", () => {
    const start = pushRecentFile(undefined, "files", "/apps");
    assert.equal(pushRecentFile(start, "files", "/apps"), start);
  });

  it("listeyi üst sınıra kırpar", () => {
    let map = pushRecentFile(undefined, "files", "/0");
    for (let i = 1; i <= MAX_RECENT_FILES_PER_APP + 3; i++) {
      map = pushRecentFile(map, "files", `/${i}`);
    }
    assert.equal(map.files.length, MAX_RECENT_FILES_PER_APP);
    assert.equal(map.files[0], `/${MAX_RECENT_FILES_PER_APP + 3}`);
    assert.ok(!map.files.includes("/0"));
  });

  it("sanal yolları normalize eder", () => {
    const map = pushRecentFile(undefined, "files", "/home/babel//Projeler/");
    assert.deepEqual(map.files, ["/home/babel/Projeler"]);
    const dotted = pushRecentFile(map, "files", "/home/babel/Belgeler/../Projeler");
    assert.equal(dotted, map);
  });

  it("URL'leri kırparak aynen saklar", () => {
    const map = pushRecentFile(undefined, "browser", "  https://example.com/x?y=1  ");
    assert.deepEqual(map.browser, ["https://example.com/x?y=1"]);
  });

  it("boş öğe ve boş uygulama kimliği no-op'tur", () => {
    const start = pushRecentFile(undefined, "files", "/apps");
    assert.equal(pushRecentFile(start, "files", "   "), start);
    assert.equal(pushRecentFile(start, "", "/etc"), start);
  });

  it("diğer uygulamaların listelerine dokunmaz", () => {
    const start = pushRecentFile(undefined, "code", "/a.js");
    const next = pushRecentFile(start, "writer", "/b.md");
    assert.deepEqual(next.code, ["/a.js"]);
    assert.deepEqual(next.writer, ["/b.md"]);
  });
});

describe("recentFilesFor", () => {
  it("yoksa boş dizi döner", () => {
    assert.deepEqual(recentFilesFor(undefined, "files"), []);
    assert.deepEqual(recentFilesFor({}, "files"), []);
    assert.deepEqual(recentFilesFor({ files: ["/apps"] }, "code"), []);
  });

  it("bozuk kayıtları eler", () => {
    const dirty = { files: ["/apps", "", 42, null, "/etc"] } as unknown as Record<string, string[]>;
    assert.deepEqual(recentFilesFor(dirty, "files"), ["/apps", "/etc"]);
  });
});
