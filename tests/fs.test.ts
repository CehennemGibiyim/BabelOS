import test from "node:test";
import assert from "node:assert/strict";
import { dir, file, getNode, mkdir, parseDiskBackup, rename, resetDisk, saveDisk, seedDisk, writeFile } from "../src/os/fs";

test("valid backups round-trip; malformed and unsafe trees are rejected", () => {
  const original = seedDisk();
  assert.deepEqual(parseDiskBackup(JSON.stringify(original)), original);
  for (const raw of ['{}', '{', '{"name":"/","type":"file","content":"x","modified":1}', '{"name":"/","type":"dir","modified":1,"children":{"__proto__":{"name":"__proto__","type":"file","content":"x","modified":1}}}']) {
    assert.throws(() => parseDiskBackup(raw));
  }
});

test("rename cannot overwrite an existing file or introduce unsafe names", () => {
  const root = dir("/", { a: file("a", "first"), b: file("b", "second") });
  for (const name of ["b", "../x", "__proto__", "", "."]) assert.equal(rename(root, "/a", name).ok, false);
  assert.equal(getNode(root, "/a")?.content, "first");
  assert.equal(getNode(root, "/b")?.content, "second");
  assert.equal(writeFile(root, "/__proto__", "x").ok, false);
  assert.equal(mkdir(root, "/constructor/x").ok, false);
  assert.equal(getNode(root, "/toString"), null);
});

test("storage failure is reported and reset preserves previous persistent data", () => {
  const old = globalThis.localStorage;
  let stored = "previous";
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => stored, setItem: () => { throw new Error("quota"); }, removeItem: () => { stored = ""; } } });
  try {
    assert.equal(saveDisk(seedDisk()), false);
    assert.equal(resetDisk(), null);
    assert.equal(stored, "previous");
  } finally { Object.defineProperty(globalThis, "localStorage", { configurable: true, value: old }); }
});

test("stale disk sessions reject writes rather than overwriting a newer snapshot", async () => {
  const { createDiskSession } = await import("../src/os/fs");
  let raw: string | null = null;
  const storage = { getItem: () => raw, setItem: (_key: string, value: string) => { raw = value; } };
  const first = createDiskSession(storage);
  const second = createDiskSession(storage);
  const diskA = dir("/", { a: file("a", "A") });
  const diskB = dir("/", { b: file("b", "B") });
  assert.equal(first.save(diskA), "ok");
  assert.equal(second.changed(), true);
  assert.equal(second.save(diskB), "conflict");
  assert.equal(raw, JSON.stringify(diskA));
  const reloaded = createDiskSession(storage);
  assert.equal(reloaded.save(diskB), "ok");
});

test("unavailable storage cannot be mistaken for an empty disk", async () => {
  const { createDiskSession } = await import("../src/os/fs");
  let wrote = false;
  const session = createDiskSession({ getItem: () => { throw new Error("blocked"); }, setItem: () => { wrote = true; } });
  assert.equal(session.save(seedDisk()), "unavailable");
  assert.equal(wrote, false);
});
