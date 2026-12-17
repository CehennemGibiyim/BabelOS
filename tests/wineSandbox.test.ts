import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import net from "node:net";
import { buildKit } from "../src/os/buildkit";

const script = buildKit().find((f) => f.path === "babelos-profile/airootfs/usr/local/bin/babel-wine")?.content ?? "";
const skip = process.platform === "win32";

test("babel-wine blocks EXE installation and execution until security review", { skip }, async () => {
  const tmp = mkdtempSync(join(tmpdir(), "wine-sandbox-test-"));
  const home = join(tmp, "home");
  const bin = join(tmp, "bin");
  const log = join(tmp, "bwrap-args.txt");
  const fakeDisplay = join(tmp, "wayland-0");
  mkdirSync(home);
  mkdirSync(bin);
  writeFileSync(join(home, ".babel-wine-ci-sentinel"), "host-only marker");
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
      BABEL_WINE_VERIFY_PORT: "18765",
    };
    const run = (args: string[]) => spawnSync("bash", ["-c", script, "babel-wine", ...args], { env, encoding: "utf8" });

    const create = run(["create", "demo-app"]);
    assert.equal(create.status, 0, create.stderr);
    const prefix = join(home, ".local/share/babelos/wine/demo-app");
    assert.ok(existsSync(prefix));
    assert.equal(run(["list"]).stdout.trim(), "demo-app");

    const install = run(["install", "demo-app", "/tmp/untrusted.exe"]);
    assert.notEqual(install.status, 0);
    assert.match(install.stderr, /disabled pending BabelOS Wine sandbox security review/);
    const execute = run(["run", "demo-app", "setup.exe"]);
    assert.notEqual(execute.status, 0);
    assert.match(execute.stderr, /disabled pending BabelOS Wine sandbox security review/);
    assert.equal(existsSync(log), false, "blocked commands must not invoke bubblewrap");

    // Developer-only smoke remains available to validate the packaged runtime,
    // but does not enable arbitrary installer or application execution.
    const smoke = run(["smoke", "demo-app"]);
    assert.equal(smoke.status, 0, smoke.stderr);
    const args = readFileSync(log, "utf8");
    assert.match(args, /--unshare-all/);
    assert.match(args, /--die-with-parent/);
    assert.match(args, /wine\nnotepad/);

    const verify = run(["verify", "demo-app"]);
    assert.equal(verify.status, 0, verify.stderr);
    const verifyArgs = readFileSync(log, "utf8");
    assert.match(verifyArgs, /--unshare-all/);
    assert.match(verifyArgs, /BABEL_WINE_VERIFY_PORT/);
    assert.ok(verifyArgs.indexOf("--clearenv") < verifyArgs.indexOf("BABEL_WINE_VERIFY_PORT"), "verification variables must be set after --clearenv");
    assert.match(verifyArgs, /\.babel-wine-ci-sentinel/);
    assert.match(verifyArgs, /connect_ex/);
  } finally {
    display.close();
    rmSync(tmp, { recursive: true, force: true });
  }
});
