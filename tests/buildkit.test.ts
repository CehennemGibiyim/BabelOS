import test from "node:test";
import assert from "node:assert/strict";
import { buildKit } from "../src/os/buildkit";

test("experimental installer is disabled before any disk operation", () => {
  const installer = buildKit().find(file => file.path.endsWith("/babel-install"));
  assert.ok(installer);
  const guard = installer.content.indexOf("exit 1");
  assert.ok(guard > 0 && guard < installer.content.indexOf("sgdisk --zap-all"));
  assert.match(installer.content, /devre dışı/);
});

test("buildkit: hyprland.conf ayarlardaki klavye düzenini kullanır", () => {
  const conf = (k: string) => buildKit(k).find(f => f.path.endsWith("hyprland.conf"))?.content ?? "";
  assert.ok(conf("de").includes("kb_layout = de"));
  assert.ok(conf("tr").includes("kb_layout = tr"));
  assert.ok(!conf("de").includes("kb_layout = tr"));
});
