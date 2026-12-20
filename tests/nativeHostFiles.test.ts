import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { createHostFiles } = require("../native/host-files.cjs") as { createHostFiles: (dialog: unknown) => { choose: (owner: unknown) => Promise<{ok:boolean;token?:string}>; list: (token:string, relative:string) => Promise<{ok:boolean;entries?:{name:string;type:string}[];error?:string}> } };

test("native host folder grants list only selected tree and reject traversal and symlinks", async () => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "babelos-host-files-"));
  const root = path.join(base, "chosen");
  await fs.mkdir(path.join(root, "folder"), { recursive: true });
  await fs.writeFile(path.join(root, "note.txt"), "secret");
  await fs.symlink(base, path.join(root, "escape"));
  const bridge = createHostFiles({ showOpenDialog: async () => ({ canceled: false, filePaths: [root] }) });
  try {
    const grant = await bridge.choose(null);
    assert.equal(grant.ok, true);
    const listing = await bridge.list(grant.token!, "");
    assert.deepEqual(listing.entries, [{ name: "folder", type: "dir" }, { name: "note.txt", type: "file" }]);
    assert.equal((await bridge.list(grant.token!, "../" )).ok, false);
    assert.equal((await bridge.list(grant.token!, "escape" )).ok, false);
    assert.equal((await bridge.list("unknown", "")).ok, false);
  } finally { await fs.rm(base, { recursive: true, force: true }); }
});
