import test from "node:test";
import assert from "node:assert/strict";
import { MAX_DISK_BACKUP_BYTES, dir, file, getNode, mkdir, parseDiskBackup, rename, resetDisk, saveDisk, seedDisk, writeFile } from "../src/os/fs";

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

test("damaged or unsupported stored disk stays untouched until a validated explicit restore", async () => {
  const { createDiskSession } = await import("../src/os/fs");
  for (const broken of ["{", "", "{}", '{"name":"/","type":"dir"}']) {
    let raw: string | null = broken;
    const disk = createDiskSession({ getItem: () => raw, setItem: (_, value) => { raw = value; } });
    assert.equal(disk.initial.state, "damaged");
    assert.equal(disk.initial.raw, broken);
    assert.equal(disk.save(seedDisk()), "damaged");
    assert.equal(disk.restore({} as never), "invalid");
    assert.equal(raw, broken);
    const restored = dir("/", { ok: file("ok", "recovered") });
    assert.equal(disk.restore(restored), "ok");
    assert.equal(raw, JSON.stringify(restored));
    assert.equal(disk.save(seedDisk()), "ok");
  }
});

test("recovery detects another tab changing the original invalid data", async () => {
  const { createDiskSession } = await import("../src/os/fs");
  let raw = "bad";
  const disk = createDiskSession({ getItem: () => raw, setItem: (_, value) => { raw = value; } });
  raw = "newer data";
  assert.equal(disk.restore(seedDisk()), "conflict");
  assert.equal(raw, "newer data");
});

test("initial disk is validated and loaded from the same snapshot", async () => {
  const { createDiskSession } = await import("../src/os/fs");
  const original = dir("/", { original: file("original", "yes") });
  let raw = JSON.stringify(original);
  const disk = createDiskSession({ getItem: () => raw, setItem: (_, value) => { raw = value; } });
  assert.equal(disk.initial.state, "ready");
  assert.deepEqual(disk.initial.root, original);
  assert.equal(createDiskSession({ getItem: () => { throw new Error(); }, setItem: () => {} }).initial.state, "unavailable");
});


test("writes that exceed disk tree limits are rejected without changing the saved snapshot", async () => {
  const { createDiskSession } = await import("../src/os/fs");
  const initial = dir("/", { original: file("original", "safe") });
  let raw = JSON.stringify(initial);
  const session = createDiskSession({ getItem: () => raw, setItem: (_, value) => { raw = value; } });
  const previous = raw;
  const deep = mkdir(initial, "/" + Array.from({ length: 65 }, (_, i) => `d${i}`).join("/"));
  assert.equal(deep.ok, true);
  assert.equal(session.save(deep.root), "invalid");
  assert.equal(raw, previous);
  const many = dir("/");
  for (let i = 0; i < 10000; i++) many.children![`f${i}`] = file(`f${i}`, "");
  assert.equal(session.save(many), "invalid");
  assert.equal(raw, previous);
  assert.equal(session.restore({} as never), "invalid");
  assert.equal(raw, previous);
  assert.equal(createDiskSession({ getItem: () => raw, setItem: (_, value) => { raw = value; } }).initial.state, "ready");
});


test("backup size is measured in UTF-8 bytes and larger exports remain parseable", () => {
  const raw = JSON.stringify(dir("/", { a: file("a", "ğ".repeat(3 * 1024 * 1024)) }), null, 2);
  const bytes = new TextEncoder().encode(raw).byteLength;
  assert.ok(bytes > 5 * 1024 * 1024 && bytes < MAX_DISK_BACKUP_BYTES);
  assert.equal(parseDiskBackup(raw).children?.a.content?.length, 3 * 1024 * 1024);
  assert.doesNotThrow(() => parseDiskBackup(raw, bytes));
  assert.throws(() => parseDiskBackup(raw, bytes - 1), /boyut sınırını/);
});

test("failed large restore leaves previous disk intact", async () => {
  const { createDiskSession } = await import("../src/os/fs");
  const previous = JSON.stringify(seedDisk());
  let raw = previous;
  const disk = createDiskSession({ getItem: () => raw, setItem: () => { throw new Error("quota"); } });
  const restored = parseDiskBackup(JSON.stringify(dir("/", { a: file("a", "ğ".repeat(3 * 1024 * 1024)) })));
  assert.equal(disk.restore(restored), "unavailable");
  assert.equal(raw, previous);
});


test("another tab writing during serialization is not overwritten by save or restore", async () => {
  const { createDiskSession } = await import("../src/os/fs");
  for (const operation of ["save", "restore"] as const) {
    let raw: string | null = JSON.stringify(seedDisk());
    const disk = createDiskSession({ getItem: () => raw, setItem: (_, value) => { raw = value; } });
    const newer = JSON.stringify(dir("/", { other: file("other", "newer tab") }));
    const candidate = dir("/", { mine: file("mine", "stale tab") });
    Object.defineProperty(candidate, "toJSON", { value: () => {
      raw = newer; // Simulate another session committing while serialization runs.
      return { ...candidate };
    } });
    assert.equal(disk[operation](candidate), "conflict");
    assert.equal(raw, newer);
    assert.equal(disk.changed(), true);
  }
});
