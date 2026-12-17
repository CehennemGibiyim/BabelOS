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
  const privileged = kit.find((f) => f.path === "babelos-profile/airootfs/usr/local/libexec/babelos-wine-install")?.content;
  assert.ok(privileged);
  assert.match(privileged, /\[\[ "\$#" -ne 0 \]\]/);
  assert.match(privileged, /exec \/usr\/bin\/pacman -Syu --needed --noconfirm wine wine-mono winetricks/);
  assert.doesNotMatch(privileged, /\$@|\$\*/);
  assert.match(packages, /^polkit-gnome$/m);
});

test("per-app Wine runner keeps the prefix private and disables network access", () => {
  const runner = buildKit().find((f) => f.path === "babelos-profile/airootfs/usr/local/bin/babel-wine")?.content ?? "";
  assert.match(runner, /babel-wine create <id>/);
  assert.match(runner, /babel-wine install <id> <setup\.exe>/);
  assert.match(runner, /--unshare-all/);
  assert.match(runner, /--die-with-parent/);
  assert.match(runner, /--bind "\$prefix" \/prefix/);
  assert.match(runner, /--ro-bind "\$install_source" \/input\/setup\.exe/);
  assert.match(runner, /wine \/input\/setup\.exe/);
  assert.match(runner, /--setenv WINEPREFIX \/prefix/);
  assert.match(runner, /realpath -e -- "\$prefix\/drive_c\/\$rel"/);
  assert.match(runner, /target" == "\$prefix\/drive_c\/"\*/);
  assert.doesNotMatch(runner, /--share-net|--bind "\$HOME"/);
});

test("babeld status is read-only and install accepts no client command", () => {
  const source = buildKit().find((f) => f.path === "babeld/babeld.py")?.content ?? "";
  assert.match(source, /\/api\/runtime\/wine/);
  assert.match(source, /subprocess\.run\(\["pacman", "-Q", package\]/);
  assert.doesNotMatch(source, /subprocess\.run\(.*shell=True/s);
  assert.match(source, /"ready": all\(installed\.values\(\)\)/);
  assert.match(source, /self\.headers\.get\("Origin"\) != "null"/);
  assert.match(source, /\["\/usr\/bin\/pkexec", "\/usr\/local\/libexec\/babelos-wine-install"\]/);
  assert.match(source, /get\("Content-Type", ""\)\.split/);
  assert.match(source, /"already_running"/);
});
