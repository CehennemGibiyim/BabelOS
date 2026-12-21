import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { createHostFiles } = require("../native/host-files.cjs") as { createHostFiles: (dialog: unknown) => { choose: (owner: unknown) => Promise<{ok:boolean;token?:string}>; revoke: (token:string) => {ok:boolean}; list: (token:string, relative:string) => Promise<{ok:boolean;entries?:{name:string;type:string}[];error?:string}>; readText: (token:string, relative:string) => Promise<{ok:boolean;text?:string;error?:string}>; createDirectory: (token:string,parent:string,name:string) => Promise<{ok:boolean;error?:string}>; rename: (token:string,relative:string,name:string) => Promise<{ok:boolean;error?:string}>; copyFile: (token:string,relative:string,name:string) => Promise<{ok:boolean;error?:string}>; move: (token:string,relative:string,destination:string) => Promise<{ok:boolean;error?:string}> } };

test("native host folder grants list only selected tree and reject traversal and symlinks", async () => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "babelos-host-files-"));
  const root = path.join(base, "chosen");
  await fs.mkdir(path.join(root, "folder"), { recursive: true });
  await fs.writeFile(path.join(root, "note.txt"), "secret");
  await fs.writeFile(path.join(root, "binary.bin"), Buffer.from([0, 1, 2]));
  await fs.writeFile(path.join(root, "large.txt"), Buffer.alloc(1024 * 1024 + 1, 65));
  await fs.symlink(base, path.join(root, "escape"));
  const bridge = createHostFiles({ showOpenDialog: async () => ({ canceled: false, filePaths: [root] }) });
  try {
    const grant = await bridge.choose(null);
    assert.equal(grant.ok, true);
    const listing = await bridge.list(grant.token!, "");
    assert.deepEqual(listing.entries, [{ name: "folder", type: "dir" }, { name: "binary.bin", type: "file" }, { name: "large.txt", type: "file" }, { name: "note.txt", type: "file" }]);
    assert.deepEqual(await bridge.readText(grant.token!, "note.txt"), { ok: true, text: "secret" });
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
    assert.equal((await bridge.list(grant.token!, "../" )).ok, false);
    assert.equal((await bridge.list(grant.token!, "escape" )).ok, false);
    assert.equal((await bridge.list("unknown", "")).ok, false);
    assert.equal(bridge.revoke(grant.token!).ok, true);
    assert.equal((await bridge.list(grant.token!, "")).ok, false);
  } finally { await fs.rm(base, { recursive: true, force: true }); }
});
