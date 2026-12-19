import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const root = join(process.cwd(), "public/omni-ai-os");

test("Omni-AI OS Pages prototype ships standalone static files and 20+ matched app icons", () => {
  for (const file of ["index.html", "style.css", "app.js", "icon-manifest.json", "app-catalog.json", "README.md"]) {
    assert.ok(readFileSync(join(root, file), "utf8").length > 0, `empty/missing Pages asset ${file}`);
  }
  const catalog = JSON.parse(readFileSync(join(root, "app-catalog.json"), "utf8")) as Array<{ id: string; profile: string }>;
  const manifest = JSON.parse(readFileSync(join(root, "icon-manifest.json"), "utf8")) as { icons: Record<string, { glyph: string; animation: string }> };
  assert.ok(catalog.length >= 20);
  for (const app of catalog) {
    assert.ok(manifest.icons[app.id], `missing icon animation for ${app.id}`);
    assert.ok(manifest.icons[app.id].glyph && manifest.icons[app.id].animation);
    assert.ok(app.profile, `missing compatibility/install profile for ${app.id}`);
  }
});

test("Omni-AI OS demo is vanilla, syntax-valid and has no remote AI/font dependency", () => {
  const html = readFileSync(join(root, "index.html"), "utf8");
  const css = readFileSync(join(root, "style.css"), "utf8");
  const js = readFileSync(join(root, "app.js"), "utf8");
  assert.match(html, /style\.css/);
  assert.match(html, /app\.js/);
  assert.doesNotMatch(html, /react|vite|type="module"/i);
  assert.doesNotMatch(css, /@import\s+url\(/i);
  assert.doesNotMatch(js, /fetch\s*\(\s*['"]https?:/i);
  assert.match(js, /localStorage/);
  const syntax = spawnSync(process.execPath, ["--check", join(root, "app.js")], { encoding: "utf8" });
  assert.equal(syntax.status, 0, syntax.stderr);
});
