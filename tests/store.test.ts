import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// Depo, görsel varlıkları içe aktaran modüllere bağlı; testte yer tutucu yeterli.
registerHooks({
  load(url, context, nextLoad) {
    if (/\.(jpg|jpeg|png|webp|gif|svg|wasm)(\?.*)?$/.test(url)) return { format: "module", source: "export default 'asset'", shortCircuit: true };
    return nextLoad(url, context);
  },
});

const data = new Map<string, string>();
const storage = {
  getItem: (key: string) => data.get(key) ?? null,
  setItem: (key: string, value: string) => { data.set(key, value); },
  removeItem: (key: string) => { data.delete(key); },
};
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
Object.defineProperty(globalThis, "location", { configurable: true, value: { hash: "", protocol: "http:", search: "" } });
Object.defineProperty(globalThis, "window", { configurable: true, value: { matchMedia: () => ({ matches: false }), addEventListener: () => {} } });

const { useOS, parseTrash } = await import("../src/os/store");
const { getNode, parseDiskBackup, DISK_KEY } = await import("../src/os/fs");

const os = () => useOS.getState();
const content = (path: string) => getNode(os().fs, path)?.content;
/** Sayfa yenilendiğinde okunacak disk ve çöp kutusu. */
const persistedDisk = () => parseDiskBackup(data.get(DISK_KEY)!);
const persistedTrash = () => parseTrash(data.get("babelos.trash.v1") ?? null);

test("silinen öğeler kalıcı çöpe gider ve tek adımda geri alınır", () => {
  assert.equal(os().writePath("/home/babel/a.txt", "A"), true);
  assert.equal(os().writePath("/home/babel/b.txt", "B"), true);
  assert.equal(os().deletePaths(["/home/babel/a.txt", "/home/babel/b.txt", "/home/babel/yok.txt"]), true);
  assert.equal(getNode(persistedDisk(), "/home/babel/a.txt"), null);
  assert.deepEqual(persistedTrash().map((t) => t.node.name).sort(), ["a.txt", "b.txt"]);
  assert.equal(os().undoFs(), true);
  assert.equal(content("/home/babel/a.txt"), "A");
  assert.equal(content("/home/babel/b.txt"), "B");
  assert.deepEqual(persistedTrash(), []);
});

test("geri alma, sonradan yapılan yazımı silmez", () => {
  assert.equal(os().deletePath("/home/babel/a.txt"), true);
  assert.equal(os().writePath("/home/babel/yeni.txt", "sonra"), true);
  assert.equal(os().undoFs(), false);
  assert.equal(content("/home/babel/yeni.txt"), "sonra");
  assert.equal(getNode(persistedDisk(), "/home/babel/yeni.txt")?.content, "sonra");
  // Silinen dosya hâlâ çöpten kurtarılabilir.
  const item = os().trash.find((t) => t.node.name === "a.txt")!;
  assert.equal(os().trashRestore(item.id), true);
  assert.equal(content("/home/babel/a.txt"), "A");
});

test("çöpten geri yüklemeyi geri almak öğeyi çöpe döndürür (yok etmez)", () => {
  assert.equal(os().deletePath("/home/babel/b.txt"), true);
  const item = os().trash.find((t) => t.node.name === "b.txt")!;
  assert.equal(os().trashRestore(item.id), true);
  assert.equal(os().undoFs(), true);
  assert.equal(getNode(os().fs, "/home/babel/b.txt"), null);
  assert.ok(persistedTrash().some((t) => t.id === item.id), "öğe çöpte kalmalı");
});

test("aynı klasöre kes-yapıştır adı değiştirmez", () => {
  os().setFsClipboard({ paths: ["/home/babel/a.txt"], cut: true });
  const before = os().fs;
  assert.equal(os().pasteInto("/home/babel"), true);
  assert.equal(os().fs, before);
  assert.equal(os().fsClipboard, null);
  assert.equal(content("/home/babel/a.txt"), "A");
  assert.equal(os().movePath("/home/babel/a.txt", "/home/babel"), true);
  assert.equal(getNode(os().fs, "/home/babel/a - kopya.txt"), null);
});

test("geri yükleme noktası diske yazılır ve geri alınabilir", () => {
  assert.equal(os().takeSnapshot("test"), true);
  const snapshot = os().snapshots.at(-1)!;
  assert.equal(os().writePath("/home/babel/a.txt", "değişti"), true);
  assert.equal(os().restoreSnapshot(snapshot.id), true);
  assert.equal(content("/home/babel/a.txt"), "A");
  assert.equal(getNode(persistedDisk(), "/home/babel/a.txt")?.content, "A", "yenilemede kaybolmamalı");
  assert.equal(os().undoFs(), true);
  assert.equal(getNode(persistedDisk(), "/home/babel/a.txt")?.content, "değişti");
});

test("kalıcı silme çöp bırakmaz; başka sekme yazdıysa çöp boşaltılmaz", () => {
  const count = os().trash.length;
  assert.equal(os().deletePaths(["/home/babel/a.txt"], { trash: false }), true);
  assert.equal(os().trash.length, count);
  data.set(DISK_KEY, data.get(DISK_KEY)! + " ");
  os().trashEmpty();
  assert.equal(os().trash.length, count);
  assert.equal(os().diskConflict, true);
});

test("bozuk çöp kayıtları atlanır", () => {
  const good = { id: "t-1", origin: "/home/babel", at: 1, node: { name: "x", type: "file", content: "", modified: 1 } };
  const raw = JSON.stringify([good, { ...good, id: "t-2", node: { name: "../x", type: "file", content: "", modified: 1 } }, { ...good, origin: 5 }, null]);
  assert.deepEqual(parseTrash(raw).map((t) => t.id), ["t-1"]);
  assert.deepEqual(parseTrash("{"), []);
});
