import test from "node:test";
import assert from "node:assert/strict";
import { buildKit } from "../src/os/buildkit";
import { spawnSync } from "node:child_process";

test("experimental installer is disabled before any disk operation", () => {
  const installer = buildKit().find(file => file.path.endsWith("/babel-install"));
  assert.ok(installer);
  const guard = installer.content.indexOf("exit 1");
  assert.ok(guard > 0 && guard < installer.content.indexOf("sgdisk --zap-all"));
  assert.match(installer.content, /devre dışı/);
});

test("Arch update helper is generated, syntax-valid, and refuses partial or Kali updates", () => {
  const files = buildKit();
  const helper = files.find(file => file.path === "babelos-profile/airootfs/usr/local/bin/babelos-update");
  const profile = files.find(file => file.path.endsWith("/profiledef.sh"));
  assert.ok(helper);
  assert.ok(profile?.content.includes('["/usr/local/bin/babelos-update"]="root:root:755"'));
  const syntax = spawnSync("bash", ["-n"], { input: helper.content, encoding: "utf8" });
  assert.equal(syntax.status, 0, syntax.stderr);
  assert.match(helper.content, /pacman -Syu/);
  assert.doesNotMatch(helper.content, /pacman -Sy(?:\\s|$)/);
  assert.match(helper.content, /Kali repositories are configured/);
  assert.match(helper.content, /No configured Snapper root snapshot/);
});

test("buildkit: hyprland.conf ayarlardaki klavye düzenini kullanır", () => {
  const conf = (k: string) => buildKit(k).find(f => f.path.endsWith("hyprland.conf"))?.content ?? "";
  assert.ok(conf("de").includes("kb_layout = de"));
  assert.ok(conf("tr").includes("kb_layout = tr"));
  assert.ok(!conf("de").includes("kb_layout = tr"));
});
