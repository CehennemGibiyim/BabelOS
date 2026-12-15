import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { STRINGS, en, PACKS } from "../src/os/i18nDict";
import { ROWS } from "../src/os/desktopStrings";

test("i18n: STRINGS ↔ en key parity, no empty values", () => {
  const trKeys = Object.keys(STRINGS);
  const enKeys = new Set(Object.keys(en));
  for (const k of trKeys) assert.ok(enKeys.has(k), `en missing: ${k}`);
  for (const k of enKeys) assert.ok(k in STRINGS, `en orphan: ${k}`);
  for (const k of trKeys) assert.ok(STRINGS[k].trim(), `tr empty: ${k}`);
  for (const k of enKeys) assert.ok(en[k].trim(), `en empty: ${k}`);
});

test("i18n: built-in packs have no orphan or empty entries", () => {
  for (const [loc, pack] of Object.entries(PACKS)) {
    if (loc === "tr" || loc === "en") continue;
    for (const [k, v] of Object.entries(pack)) {
      assert.ok(k in STRINGS, `${loc} orphan: ${k}`);
      assert.ok(v.trim(), `${loc} empty: ${k}`);
    }
  }
});

test("i18n: at least 25 built-in packs, each covering the reference core", () => {
  const codes = Object.keys(PACKS);
  assert.ok(codes.length >= 25, `expected >=25 packs, got ${codes.length}: ${codes.join(",")}`);
  const core = Object.keys(PACKS.de);
  assert.ok(core.length >= 50, "reference core (PACKS.de) too small");
  for (const [loc, pack] of Object.entries(PACKS)) {
    for (const k of core) assert.ok(k in pack, `${loc} missing core key: ${k}`);
  }
});

test("i18n: desktopStrings rows are 11 non-empty columns", () => {
  const rows = Object.entries(ROWS);
  assert.ok(rows.length > 0, "ROWS must not be empty");
  for (const [k, cols] of rows) {
    assert.equal(cols.length, 11, `${k}: expected 11 columns, got ${cols.length}`);
    for (const c of cols) assert.ok(c.trim(), `${k}: empty column`);
  }
});

// Every literal key passed to t()/tt() in src/ — plus the Docs/IsoStudio `mdKey:`/`t:` key
// fields that are fed to t() dynamically — must exist in STRINGS. Non-key string values
// (no dots, e.g. plain labels) are skipped.
test("i18n: every translated key used in src/ exists in STRINGS", () => {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const e of readdirSync(dir)) {
      const p = join(dir, e);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(e)) files.push(p);
    }
  };
  walk(join(process.cwd(), "src"));
  assert.ok(files.length > 10, "source scan found too few files");

  const looksLikeKey = (s: string) => /^[a-z][a-z0-9]*(\.[a-z0-9]+)+$/.test(s);
  const missing: string[] = [];
  const scans: RegExp[] = [
    /\bt\(\s*"([a-z][a-zA-Z0-9_.]*)"/g,
    /\btt\(\s*[A-Za-z_$][\w$]*\s*,\s*"([a-z][a-zA-Z0-9_.]*)"/g,
    /\bmdKey:\s*"([a-z][a-zA-Z0-9_.]*)"/g,
    /\bt:\s*"([a-z][a-zA-Z0-9_.]*)"/g,
  ];
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    for (const re of scans) {
      re.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = re.exec(src))) {
        const key = m[1];
        if (!looksLikeKey(key)) continue;
        if (!(key in STRINGS)) missing.push(`${f}: ${key}`);
      }
    }
  }
  assert.deepEqual(missing, [], `keys missing from STRINGS:\n${missing.join("\n")}`);
});
