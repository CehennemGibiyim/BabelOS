import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildKit } from "../src/os/buildkit";

const helper = buildKit().find((file) => file.path === "babelos-profile/airootfs/usr/local/bin/babel-flatpak")?.content ?? "";

test("optional Flatpak manager is generated, executable and syntax-valid", () => {
  assert.ok(helper.includes("babel-flatpak — curated user-level Flathub apps"));
  const profile = buildKit().find((file) => file.path.endsWith("/profiledef.sh"))?.content ?? "";
  assert.ok(profile.includes('["/usr/local/bin/babel-flatpak"]="root:root:755"'));
  assert.ok(!buildKit().find((file) => file.path.endsWith("/packages.x86_64"))?.content.includes("\nflatpak\n"), "Flatpak stays opt-in, not in the base ISO");
  const syntax = spawnSync("bash", ["-n"], { input: helper, encoding: "utf8" });
  assert.equal(syntax.status, 0, syntax.stderr);
});

test("Flatpak manager uses fixed app IDs, signed Flathub remote, user installs and interactive consent", () => {
  assert.match(helper, /https:\/\/dl\.flathub\.org\/repo\/flathub\.flatpakrepo/);
  assert.match(helper, /firefox\).*org\.mozilla\.firefox/);
  assert.match(helper, /vlc\).*org\.videolan\.VLC/);
  assert.match(helper, /gimp\).*org\.gimp\.GIMP/);
  assert.match(helper, /libreoffice\).*org\.libreoffice\.LibreOffice/);
  assert.match(helper, /flatpak install --user flathub/);
  assert.match(helper, /flatpak run/);
  assert.doesNotMatch(helper, /--assumeyes|--noninteractive/);
  assert.doesNotMatch(helper, /flatpak install --system/);
});

test("Flatpak install and run use only the fixed user-scoped app ID", () => {
  const dir = mkdtempSync(join(tmpdir(), "babel-flatpak-allowlist-"));
  try {
    const bin = join(dir, "bin");
    mkdirSync(bin);
    const log = join(dir, "flatpak.log");
    writeFileSync(join(bin, "flatpak"), `#!/bin/sh\nprintf '%s\\n' "$*" >> "$FLATPAK_CALL_LOG"\n`, { mode: 0o755 });
    const script = join(dir, "babel-flatpak");
    writeFileSync(script, helper, { mode: 0o755 });
    const env = { ...process.env, PATH: `${bin}:/usr/bin:/bin`, FLATPAK_CALL_LOG: log };
    const install = spawnSync("bash", [script, "install", "firefox"], { encoding: "utf8", env });
    assert.equal(install.status, 0, install.stderr);
    const calls = readFileSync(log, "utf8");
    assert.ok(calls.includes("remote-add --user --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo"));
    assert.ok(calls.includes("install --user flathub org.mozilla.firefox"));
    const run = spawnSync("bash", [script, "run", "firefox"], { encoding: "utf8", env });
    assert.equal(run.status, 0, run.stderr);
    assert.ok(readFileSync(log, "utf8").includes("run org.mozilla.firefox"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Flatpak manager rejects arbitrary app IDs before invoking flatpak", () => {
  const dir = mkdtempSync(join(tmpdir(), "babel-flatpak-test-"));
  try {
    const bin = join(dir, "bin");
    mkdirSync(bin);
    const log = join(dir, "flatpak.log");
    writeFileSync(join(bin, "flatpak"), `#!/bin/sh\necho called >> '${log}'\nexit 0\n`, { mode: 0o755 });
    const script = join(dir, "babel-flatpak");
    writeFileSync(script, helper, { mode: 0o755 });
    const result = spawnSync("bash", [script, "install", "org.example.attacker"], {
      encoding: "utf8",
      env: { ...process.env, PATH: `${bin}:/usr/bin:/bin` },
    });
    assert.equal(result.status, 2);
    assert.match(result.stderr, /Unknown app alias/);
    assert.throws(() => readFileSync(log));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
