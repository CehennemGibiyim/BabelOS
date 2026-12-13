import test from "node:test";
import assert from "node:assert/strict";
import {
  EXTENSION_FORMAT,
  activeRules,
  createExtensionManifest,
  extensionFileName,
  extensionIdFrom,
  matchesUrl,
  parseExtension,
  rulesForAddress,
  scriptRunsOn,
  serializeExtension,
  validateExtension,
  type ExtensionManifest,
} from "../src/os/extensionPackage";

const base = { format: EXTENSION_FORMAT, version: 1, id: "temiz-oku", name: "Temiz Oku", icon: "📖", kind: "rules" } as const;
const rule = {
  id: "ana",
  label: "Ana kural",
  urls: [{ type: "domain" as const, value: "example.com" }],
  hide: ["aside", ".cookie-banner"],
  css: "article { max-width: 72ch; }",
};

test("rule extensions round-trip and match subdomains", () => {
  const made = validateExtension({ ...base, rules: [rule] });
  assert.equal(made.ok, true);
  const back = parseExtension(serializeExtension(made.extension!));
  assert.deepEqual(back.extension, made.extension);
  assert.equal(extensionFileName(made.extension!), "temiz-oku.bext");
  assert.equal(matchesUrl(rule.urls, "https://news.example.com/a"), true);
  assert.equal(matchesUrl(rule.urls, "https://example.com/"), true);
  assert.equal(matchesUrl(rule.urls, "https://notexample.com/"), false);
  assert.equal(matchesUrl(rule.urls, "javascript:alert(1)"), false);
});

test("bad manifests are rejected with specific codes", () => {
  assert.equal(parseExtension("{").error?.code, "json");
  assert.equal(validateExtension({ ...base, format: "chrome" }).error?.code, "format");
  assert.equal(validateExtension({ ...base, version: 7, rules: [rule] }).error?.code, "version");
  assert.equal(validateExtension({ ...base, id: "A B" }).error?.code, "fields");
  assert.equal(validateExtension({ ...base, kind: "magic" }).error?.code, "fields");
  assert.equal(validateExtension({ ...base, rules: [] }).error?.code, "rules");
  assert.equal(validateExtension({ ...base, rules: [rule, rule] }).error?.code, "rules");
  assert.equal(validateExtension({ ...base, rules: [{ ...rule, hide: ["a{} body{display:none}"] }] }).error?.code, "rules");
  assert.equal(validateExtension({ ...base, rules: [{ ...rule, css: "@import url(https://evil.example/x.css);" }] }).error?.code, "rules");
  assert.equal(validateExtension({ ...base, rules: [{ ...rule, urls: [{ type: "domain", value: "*.bad host" }] }] }).error?.code, "rules");
  assert.equal(validateExtension({ ...base, rules: [rule], script: "alert(1)" }).error?.code, "fields");
});

test("script extensions need explicit permission and allow-listed hosts", () => {
  const script = { format: EXTENSION_FORMAT, version: 1, id: "saat", name: "Saat", kind: "script", script: "document.title='x'", matches: ["youtube.com"] };
  assert.equal(validateExtension(script).error?.code, "permission");
  assert.equal(validateExtension({ ...script, permissionNote: "kısa" }).error?.code, "permission");
  assert.equal(validateExtension({ ...script, permissionNote: "yalnızca saat gösterir", matches: [] }).error?.code, "fields");
  const ok = validateExtension({ ...script, permissionNote: "yalnızca saat gösterir" });
  assert.equal(ok.ok, true);
  assert.equal(scriptRunsOn(ok.extension!, "https://www.youtube.com/watch?v=x"), true);
  assert.equal(scriptRunsOn(ok.extension!, "https://example.com/"), false);
  assert.equal(scriptRunsOn(ok.extension!, "chrome://settings"), false);
});

test("only enabled rules apply, and filters are re-validated on read", () => {
  const ext = createExtensionManifest({ id: "test-ext", name: "Test", rules: [{ ...rule, enabled: false }, { ...rule, id: "ikinci", label: "İkinci" }] });
  assert.equal(activeRules(ext).length, 1);
  const installed: ExtensionManifest[] = [ext];
  assert.equal(rulesForAddress(installed, "https://example.com/x").length, 1);
  assert.equal(rulesForAddress(installed, "https://unrelated.test/x").length, 0);
});

test("ids are slugged from Turkish names", () => {
  assert.equal(extensionIdFrom("Çok Güzel Eklenti"), "cok-guzel-eklenti");
  assert.match(extensionIdFrom("é"), /^ext-[a-z0-9]+$/);
});
