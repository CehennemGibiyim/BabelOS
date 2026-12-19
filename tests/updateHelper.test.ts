import test from "node:test";
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { buildKit } from "../src/os/buildkit";

function fixture() {
  const source = buildKit().find(file => file.path === "babelos-profile/airootfs/usr/local/bin/babelos-update");
  assert.ok(source);
  const root = mkdtempSync(join(tmpdir(), "babelos-update-safety-"));
  const bin = join(root, "bin");
  const state = join(root, "state");
  const config = join(root, "pacman.conf");
  const script = join(root, "babelos-update");
  const log = join(root, "commands.log");
  mkdirSync(bin);
  writeFileSync(config, "[options]\nSigLevel = Required DatabaseOptional\n");
  const writeStub = (name: string, body: string) => {
    const file = join(bin, name);
    writeFileSync(file, `#!/usr/bin/env bash\n${body}\n`);
    chmodSync(file, 0o755);
  };
  writeStub("pacman-conf", `case "$1" in
  --repo-list) echo "core extra" ;;
  SigLevel) echo "Required DatabaseOptional" ;;
esac`);
  writeStub("pacman", `echo "pacman $*" >> "$COMMAND_LOG"
case "$*" in
  "-Qqe") echo base ;;
  "-Syu") exit "\${PACMAN_UPDATE_EXIT:-0}" ;;
  *) exit 2 ;;
esac`);
  writeStub("snapper", `echo "snapper $*" >> "$COMMAND_LOG"
case "$*" in
  "list-configs")
    if [[ "\${SNAPPER_CONFIGURED:-0}" == 1 ]]; then printf 'Config | Subvolume\\nroot | /\\n'; else exit 1; fi ;;
  "-c root list")
    if [[ "\${SNAPPER_HAS_ID:-0}" == 1 ]]; then printf ' # | Type | Description\\n 1 | single | known\\n'; else printf ' # | Type | Description\\n 2 | single | other\\n'; fi ;;
  "-c root create --type pre"*)
    if [[ "\${SNAPSHOT_PRE_FAIL:-0}" == 1 ]]; then exit 9; fi
    printf 1 ;;
  "-c root create --type post"*)
    if [[ "\${SNAPSHOT_POST_FAIL:-0}" == 1 ]]; then exit 9; fi
    exit 0 ;;
  "-c root rollback 1") exit 0 ;;
  *) exit 2 ;;
esac`);

  // Test-only edits redirect state/config to the temp directory and bypass only
  // the EUID guard; all pacman/snapper commands are isolated executable stubs.
  const scriptText = source.content
    .replace("STATE=/var/lib/babelos/updates", `STATE=${state}`)
    .replaceAll("/etc/pacman.conf", config)
    .replaceAll("/run/lock/babelos-update.lock", join(root, "update.lock"))
    .replace('[[ $EUID -eq 0 ]] || { echo "Run with sudo: babelos-update update" >&2; exit 1; }', "true")
    .replaceAll('[[ $EUID -eq 0 ]] || { echo "Run with sudo." >&2; exit 1; }', "true");
  writeFileSync(script, scriptText);
  chmodSync(script, 0o755);
  const run = (args: string[], extra: NodeJS.ProcessEnv = {}, input?: string) => spawnSync("bash", [script, ...args], {
    encoding: "utf8",
    input,
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, COMMAND_LOG: log, ...extra },
  });
  return { root, state, config, log, run, dispose: () => rmSync(root, { recursive: true, force: true }) };
}

test("concurrent update lock refusal happens before checks or package/snapshot operations", () => {
  const f = fixture();
  try {
    const flock = join(f.root, "bin", "flock");
    writeFileSync(flock, "#!/usr/bin/env bash\\nexit 1\\n");
    chmodSync(flock, 0o755);
    const result = f.run(["update"]);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Another BabelOS update is already running/);
    assert.equal(existsSync(f.log), false, "lock refusal must precede pacman and Snapper operations");
    assert.equal(existsSync(f.state), false, "lock refusal must not create update records");
  } finally {
    f.dispose();
  }
});

test("failed full upgrade preserves pre-update records and never reports success", () => {
  const f = fixture();
  try {
    const result = f.run(["update"], { PACMAN_UPDATE_EXIT: "23" });
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /Update failed\/interrupted/);
    assert.match(result.stderr, /Do not reboot/);
    assert.match(result.stdout, /not a full system backup/);

    const records = readdirSync(f.state);
    assert.equal(records.length, 1);
    const recordDir = join(f.state, records[0]);
    assert.equal(readFileSync(join(recordDir, "packages.explicit.before"), "utf8"), "base\n");
    assert.equal(readFileSync(join(recordDir, "pacman.conf.before"), "utf8"), readFileSync(f.config, "utf8"));
    assert.equal(existsSync(join(recordDir, "packages.explicit.after")), false);
    assert.match(readFileSync(f.log, "utf8"), /pacman -Syu/);
  } finally {
    f.dispose();
  }
});

test("pre-snapshot failure prevents pacman update from starting", () => {
  const f = fixture();
  try {
    const result = f.run(["update"], { SNAPPER_CONFIGURED: "1", SNAPSHOT_PRE_FAIL: "1" });
    assert.notEqual(result.status, 0);
    assert.match(readFileSync(f.log, "utf8"), /snapper -c root create --type pre/);
    assert.doesNotMatch(readFileSync(f.log, "utf8"), /pacman -Syu/);
  } finally {
    f.dispose();
  }
});

test("post-snapshot failure is reported without claiming the update transaction is fully recorded", () => {
  const f = fixture();
  try {
    const result = f.run(["update"], { SNAPPER_CONFIGURED: "1", SNAPSHOT_POST_FAIL: "1" });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /packages updated, but post-update snapshot creation failed/);
    assert.match(result.stderr, /Pre-update snapshot 1 is retained/);
    assert.doesNotMatch(result.stdout, /Update completed/);
    const recordDir = join(f.state, readdirSync(f.state)[0]);
    assert.equal(readFileSync(join(recordDir, "packages.explicit.after"), "utf8"), "base\n");
    assert.match(readFileSync(f.log, "utf8"), /pacman -Syu/);
  } finally {
    f.dispose();
  }
});

test("rollback requires affirmative confirmation and invokes only the selected valid snapshot", () => {
  const f = fixture();
  try {
    const cancelled = f.run(["rollback", "1"], { SNAPPER_CONFIGURED: "1", SNAPPER_HAS_ID: "1" }, "n\n");
    assert.equal(cancelled.status, 0, cancelled.stderr);
    assert.match(cancelled.stdout, /review snapshot before confirming/);
    assert.doesNotMatch(readFileSync(f.log, "utf8"), /snapper .*rollback/);

    const confirmed = f.run(["rollback", "1"], { SNAPPER_CONFIGURED: "1", SNAPPER_HAS_ID: "1" }, "y\n");
    assert.equal(confirmed.status, 0, confirmed.stderr);
    assert.match(readFileSync(f.log, "utf8"), /snapper -c root rollback 1/);
    assert.match(confirmed.stdout, /Rollback snapshot created/);
  } finally {
    f.dispose();
  }
});

test("rollback refuses when Snapper is unavailable or snapshot id does not exist", () => {
  const f = fixture();
  try {
    const missingBackend = f.run(["rollback", "1"]);
    assert.equal(missingBackend.status, 1);
    assert.match(missingBackend.stderr, /No configured Snapper root snapshot/);
    assert.doesNotMatch(readFileSync(f.log, "utf8"), /snapper .*rollback/);

    const unknownId = f.run(["rollback", "999"], { SNAPPER_CONFIGURED: "1" });
    assert.equal(unknownId.status, 1);
    assert.match(unknownId.stderr, /Snapshot 999 not found/);
    assert.doesNotMatch(readFileSync(f.log, "utf8"), /snapper .*rollback/);
  } finally {
    f.dispose();
  }
});

