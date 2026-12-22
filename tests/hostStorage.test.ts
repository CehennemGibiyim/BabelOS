import { test } from "node:test";
import assert from "node:assert/strict";
import { buildKit } from "../src/os/buildkit";

const daemon = buildKit().find(file => file.path === "babeld/babeld.py")?.content ?? "";

test("host mount API requires local origin, explicit confirmation and enumerated partitions", () => {
  assert.match(daemon, /\/api\/runtime\/storage\/mount/);
  assert.match(daemon, /self\.headers\.get\("Origin"\) != "null"/);
  assert.match(daemon, /payload\.get\("confirm"\) is not True/);
  assert.match(daemon, /row\.get\("type"\) == "part"/);
  assert.match(daemon, /mount\.startswith\("\/run\/media\/"\)/);
  assert.match(daemon, /\/dev\/\(\?:sd/);
  assert.match(daemon, /shutil\.which\("udisksctl"\)/);
  assert.match(daemon, /timeout=30, check=False/);
  assert.doesNotMatch(daemon, /shell=True/);
});
