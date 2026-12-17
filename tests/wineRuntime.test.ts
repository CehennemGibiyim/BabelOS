import test from "node:test";
import assert from "node:assert/strict";
import { buildKit } from "../src/os/buildkit";

test("Wine is an opt-in runtime module, not an ISO-baked dependency", () => {
  const kit = buildKit();
  const script = kit.find((f) => f.path === "babelos-profile/airootfs/usr/local/bin/babel-runtime-wine")?.content;
  assert.ok(script, "generated ISO kit includes the optional runtime command");
  const packages = kit.find((f) => f.path === "babelos-profile/packages.x86_64")?.content ?? "";
  assert.doesNotMatch(packages, /^wine(?:-mono)?\s*$/m);
  assert.doesNotMatch(packages, /^winetricks\s*$/m);
  assert.match(script, /pacman -Syu --needed wine wine-mono winetricks/);
  assert.match(script, /\[\[ "\$answer" == "y"/);
  assert.match(script, /x86_64/);
  assert.match(script, /henüz BabelOS sandbox\/uygulama başlatıcısı yok/);
  assert.match(script, /case "\$command_name" in/);
});

test("babeld exposes only fixed, read-only Wine package status", () => {
  const source = buildKit().find((f) => f.path === "babeld/babeld.py")?.content ?? "";
  assert.match(source, /\/api\/runtime\/wine/);
  assert.match(source, /subprocess\.run\(\["pacman", "-Q", package\]/);
  assert.doesNotMatch(source, /subprocess\.run\(.*shell=True/s);
  assert.match(source, /"ready": all\(installed\.values\(\)\)/);
});
