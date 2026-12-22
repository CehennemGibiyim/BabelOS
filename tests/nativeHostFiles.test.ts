import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { createHostFiles } = require("../native/host-files.cjs") as { createHostFiles: (dialog: unknown) => { choose: (owner: unknown, initialPath?: string) => Promise<{ok:boolean;token?:string}>; revoke: (token:string) => {ok:boolean}; list: (token:string, relative:string) => Promise<{ok:boolean;entries?:{name:string;type:string}[];error?:string}>; readText: (token:string, relative:string) => Promise<{ok:boolean;text?:string;error?:string}>; readImage: (token:string,relative:string) => Promise<{ok:boolean;mime?:string;data?:string;error?:string}>; properties: (token:string,relative:string) => Promise<{ok:boolean;type?:string;size?:number;modified?:string;mode?:number;error?:string}>; createDirectory: (token:string,parent:string,name:string) => Promise<{ok:boolean;error?:string}>; rename: (token:string,relative:string,name:string) => Promise<{ok:boolean;error?:string}>; copyFile: (token:string,relative:string,name:string) => Promise<{ok:boolean;error?:string}>; move: (token:string,relative:string,destination:string) => Promise<{ok:boolean;error?:string}>; trash: (token:string,relative:string) => Promise<{ok:boolean;error?:string}>; listTrash: (token:string) => {ok:boolean;entries?:{id:string;name:string;relative:string}[]}; emptyTrash: (token:string) => Promise<{ok:boolean;error?:string}>; restore: (token:string,id:string) => Promise<{ok:boolean;error?:string}> } };

test("native host folder grants list only selected tree and reject traversal and symlinks", async () => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "babelos-host-files-"));
  const root = path.join(base, "chosen");
  await fs.mkdir(path.join(root, "folder"), { recursive: true });
  await fs.writeFile(path.join(root, "note.txt"), "secret");
  await fs.writeFile(path.join(root, "binary.bin"), Buffer.from([0, 1, 2]));
  await fs.writeFile(path.join(root, "large.txt"), Buffer.alloc(1024 * 1024 + 1, 65));
  await fs.writeFile(path.join(root, "pixel.png"), Buffer.from([137,80,78,71,13,10,26,10]));
  await fs.writeFile(path.join(root, "fake.png"), "not an image");
  await fs.symlink(base, path.join(root, "escape"));
  let chooserOptions: { defaultPath?: string } | undefined;
  const bridge = createHostFiles({ showOpenDialog: async (_owner: unknown, options: { defaultPath?: string }) => { chooserOptions = options; return { canceled: false, filePaths: [root] }; } });
  try {
    const grant = await bridge.choose(null, root);
    assert.equal(grant.ok, true);
    assert.equal(chooserOptions?.defaultPath, root);
    const listing = await bridge.list(grant.token!, "");
    assert.deepEqual(listing.entries, [{ name: "folder", type: "dir" }, { name: "binary.bin", type: "file" }, { name: "fake.png", type: "file" }, { name: "large.txt", type: "file" }, { name: "note.txt", type: "file" }, { name: "pixel.png", type: "file" }]);
    assert.deepEqual(await bridge.readText(grant.token!, "note.txt"), { ok: true, text: "secret" });
    const props = await bridge.properties(grant.token!, "note.txt");
    assert.equal(props.ok, true);
    assert.equal(props.type, "file");
    assert.equal(props.size, 6);
    assert.equal((await bridge.properties(grant.token!, "../etc/passwd")).ok, false);
    assert.equal((await bridge.readImage(grant.token!, "pixel.png")).mime, "image/png");
    assert.equal((await bridge.readImage(grant.token!, "fake.png")).ok, false);
    assert.equal((await bridge.readImage(grant.token!, "note.txt")).ok, false);
    assert.equal((await bridge.readText(grant.token!, "binary.bin")).ok, false);
    assert.equal((await bridge.readText(grant.token!, "large.txt")).ok, false);
    assert.equal((await bridge.createDirectory(grant.token!, "", "new folder")).ok, true);
    assert.equal((await bridge.createDirectory(grant.token!, "", "../escape")).ok, false);
    assert.equal((await bridge.rename(grant.token!, "note.txt", "renamed.txt")).ok, true);
    assert.equal((await bridge.rename(grant.token!, "renamed.txt", "folder")).ok, false);
    assert.equal((await bridge.copyFile(grant.token!, "renamed.txt", "duplicate.txt")).ok, true);
    assert.equal((await bridge.move(grant.token!, "renamed.txt", "folder")).ok, true);
    assert.equal((await bridge.move(grant.token!, "folder", "folder")).ok, false);
    const movedListing = await bridge.list(grant.token!, "folder");
    assert.equal(movedListing.entries?.some(entry => entry.name === "renamed.txt"), true);
    assert.equal((await bridge.trash(grant.token!, "duplicate.txt")).ok, true);
    assert.equal(bridge.listTrash(grant.token!).entries?.length, 1);
    const reopened = createHostFiles({ showOpenDialog: async () => ({ canceled: false, filePaths: [root] }) });
    const secondGrant = await reopened.choose(null);
    const savedTrash = reopened.listTrash(secondGrant.token!);
    assert.equal(savedTrash.entries?.[0].name, "duplicate.txt");
    assert.equal((await reopened.restore(secondGrant.token!, savedTrash.entries![0].id)).ok, true);
    assert.equal((await fs.readFile(path.join(root, "duplicate.txt"), "utf8")), "secret");
    assert.equal((await reopened.trash(secondGrant.token!, "duplicate.txt")).ok, true);
    assert.equal((await reopened.emptyTrash(secondGrant.token!)).ok, true);
    await assert.rejects(fs.stat(path.join(root, "duplicate.txt")));
    assert.equal((await bridge.list(grant.token!, "../" )).ok, false);
    assert.equal((await bridge.list(grant.token!, "escape" )).ok, false);
    assert.equal((await bridge.list("unknown", "")).ok, false);
    assert.equal(bridge.revoke(grant.token!).ok, true);
    assert.equal((await bridge.list(grant.token!, "")).ok, false);
  } finally { await fs.rm(base, { recursive: true, force: true }); }
});

test("native host names may contain digits but never separators or NUL", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "babelos-host-names-"));
  await fs.writeFile(path.join(root, "a.txt"), "x");
  const bridge = createHostFiles({ showOpenDialog: async () => ({ canceled: false, filePaths: [root] }) });
  try {
    const { token } = await bridge.choose(null);
    assert.equal((await bridge.createDirectory(token!, "", "2026")).ok, true);
    assert.equal((await bridge.rename(token!, "a.txt", "rapor-2026 v10.txt")).ok, true);
    assert.equal((await bridge.copyFile(token!, "rapor-2026 v10.txt", "0.txt")).ok, true);
    for (const name of ["x/y", "x\\y", "x\0y", "..", "."]) assert.equal((await bridge.createDirectory(token!, "", name)).ok, false, JSON.stringify(name));
    assert.equal((await bridge.list(token!, "2026\\..\\..")).ok, false);
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});
