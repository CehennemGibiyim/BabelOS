import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import net from "node:net";
import { buildKit } from "../src/os/buildkit";

const script = buildKit().find((f) => f.path === "babelos-profile/airootfs/usr/local/bin/babel-wine")?.content ?? "";
const skip = process.platform === "win32";

test("babel-wine creates isolated prefixes and binds only the selected installer file", { skip }, async () => {
  const tmp = mkdtempSync(join(tmpdir(), "wine-sandbox-test-"));
  const home = join(tmp, "home");
  const bin = join(tmp, "bin");
  const installerDir = join(tmp, "downloads");
  const installer = join(installerDir, "setup.exe");
  const fakeDisplay = join(tmp, "wayland-0");
  const log = join(tmp, "bwrap-args.txt");
  mkdirSync(home);
  mkdirSync(bin);
  mkdirSync(installerDir);
  writeFileSync(installer, "not executed in test");
  writeFileSync(join(bin, "wine"), "#!/bin/sh\nexit 0\n");
  writeFileSync(join(bin, "bwrap"), "#!/bin/bash\nprintf '%s\\n' \"$@\" > \"$FAKE_BWRAP_LOG\"\n");
  chmodSync(join(bin, "wine"), 0o755);
  chmodSync(join(bin, "bwrap"), 0o755);

  const display = net.createServer();
  try {
    await new Promise<void>((resolve, reject) => {
      display.once("error", reject);
      display.listen(fakeDisplay, resolve);
    });
    const env = {
      ...process.env,
      HOME: home,
      PATH: `${bin}:/usr/bin:/bin`,
      XDG_RUNTIME_DIR: tmp,
      WAYLAND_DISPLAY: "wayland-0",
      FAKE_BWRAP_LOG: log,
    };
    const run = (args: string[]) => spawnSync("bash", ["-c", script, "babel-wine", ...args], { env, encoding: "utf8" });

    const create = run(["create", "demo-app"]);
    assert.equal(create.status, 0, create.stderr);
    const prefix = join(home, ".local/share/babelos/wine/demo-app");
    assert.ok(existsSync(prefix));
    assert.equal(run(["list"]).stdout.trim(), "demo-app");

    const install = run(["install", "demo-app", installer]);
    assert.equal(install.status, 0, install.stderr);
    const args = readFileSync(log, "utf8");
    assert.match(args, /--unshare-all/);
    assert.match(args, /--die-with-parent/);
    assert.match(args, new RegExp(`--bind\\n${prefix.replace(/[.*+?^${}()|[\\]\\]/g, "\\$&")}\\n\\/prefix`));
    assert.match(args, new RegExp(`--ro-bind\\n${installer.replace(/[.*+?^${}()|[\\]\\]/g, "\\$&")}\\n\\/input\\/setup\\.exe`));
    assert.match(args, /--setenv\nWINEPREFIX\n\/prefix/);
    assert.doesNotMatch(args, /--share-net/);
    assert.doesNotMatch(args, new RegExp(`${installerDir.replace(/[.*+?^${}()|[\\]\\]/g, "\\$&")}\\n\/input`), "installer parent directory must not be mounted");

    const smoke = run(["smoke", "demo-app"]);
    assert.equal(smoke.status, 0, smoke.stderr);
    const smokeArgs = readFileSync(log, "utf8");
    assert.match(smokeArgs, /--unshare-all/);
    assert.match(smokeArgs, /wine\nnotepad/);

    // A symlinked .exe resolving outside this prefix must be rejected before bwrap.
    const driveC = join(prefix, "drive_c");
    mkdirSync(driveC);
    const outside = join(tmp, "outside.exe");
    writeFileSync(outside, "not executed");
    symlinkSync(outside, join(driveC, "escape.exe"));
    const escape = run(["run", "demo-app", "escape.exe"]);
    assert.notEqual(escape.status, 0);
    assert.match(escape.stderr, /target must be a \.exe inside this prefix/);
  } finally {
    display.close();
    rmSync(tmp, { recursive: true, force: true });
  }
});
