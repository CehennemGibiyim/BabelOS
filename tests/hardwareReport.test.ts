import test from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { buildKit } from "../src/os/buildkit";

function fixture() {
  const report = buildKit().find(file => file.path.endsWith("/babel-hwreport"));
  assert.ok(report);
  const root = mkdtempSync(join(tmpdir(), "babelos-hwreport-"));
  const bin = join(root, "bin");
  const script = join(root, "babel-hwreport");
  mkdirSync(bin);
  writeFileSync(script, report.content);
  chmodSync(script, 0o755);
  const stub = (name: string, body: string) => {
    const path = join(bin, name);
    writeFileSync(path, `#!/usr/bin/env bash\n${body}\n`);
    chmodSync(path, 0o755);
  };
  const output = "echo 'mock-device output'";
  for (const cmd of ["free", "nproc", "lsblk", "lspci", "lsusb", "libinput", "ip", "nmcli", "bluetoothctl", "wpctl", "hwinfo", "bootctl"]) {
    stub(cmd, output);
  }
  stub("smartctl", `if [[ "$1" == --scan ]]; then echo /dev/mock0; else echo 'Device Model: TestDisk'; echo 'Serial Number: MUST-NOT-LEAK'; fi`);
  const run = (target: string) => spawnSync("bash", [script, target], {
    encoding: "utf8",
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
  });
  return { root, run, dispose: () => rmSync(root, { recursive: true, force: true }) };
}

test("hardware report gathers diagnostics without leaking disk serials and protects its file", () => {
  const f = fixture();
  try {
    const output = join(f.root, "private-report.txt");
    const result = f.run(output);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Rapor kaydedildi/);
    const contents = readFileSync(output, "utf8");
    for (const section of ["Firmware ve güvenli önyükleme", "PCI", "USB", "Ağ ve Wi-Fi", "Bluetooth", "Ses aygıtları", "Güç ve pil", "Ekranlar"]) {
      assert.ok(contents.includes(section), `missing ${section}`);
    }
    assert.match(contents, /TestDisk/);
    assert.doesNotMatch(contents, /MUST-NOT-LEAK|Serial Number/);
    assert.equal(statSync(output).mode & 0o777, 0o600, "report should be user-private by default");
  } finally {
    f.dispose();
  }
});

test("hardware report returns failure rather than success when its output cannot be written", () => {
  const f = fixture();
  try {
    const result = f.run("/proc/babelos-hwreport-unwritable.txt");
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Donanım raporu dosyaya yazılamadı/);
    assert.doesNotMatch(result.stdout, /Rapor kaydedildi/);
  } finally {
    f.dispose();
  }
});
