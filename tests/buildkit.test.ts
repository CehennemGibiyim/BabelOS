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
  const run = spawnSync("bash", ["-c", installer.content, "babel-install", "/dev/null"], {
    encoding: "utf8",
    env: { ...process.env, BABELOS_ALLOW_INSTALL: "", BABELOS_CONFIRM_DISK: "/dev/null" },
  });
  assert.equal(run.status, 1, run.stderr);
  assert.match(run.stderr, /Deneysel kurulum devre dışı/);
  assert.doesNotMatch(run.stdout + run.stderr, /sgdisk|mkfs|pacstrap/);
});

test("experimental installer validates full disk and exact target confirmation before erase", () => {
  const installer = buildKit().find(file => file.path.endsWith("/babel-install"));
  assert.ok(installer);
  const script = installer.content;
  for (const marker of [
    '[[ "$EUID" -eq 0 ]] ||',
    '[[ "$DISK" == /dev/* && -b "$DISK" ]] ||',
    '[[ "$DEVICE_TYPE" == "disk" ]] ||',
    '[[ "${BABELOS_CONFIRM_DISK:-}" == "$DISK" ]] ||',
  ]) {
    const guard = script.indexOf(marker);
    assert.ok(guard >= 0 && guard < script.indexOf("sgdisk --zap-all"), `missing/precedes erase: ${marker}`);
  }
  assert.ok(script.indexOf("MOUNTPOINTS=") < script.indexOf("sgdisk --zap-all"), "mounted-target check must precede erase");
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
