import assert from "node:assert/strict";
import { test } from "node:test";
import JSZip from "jszip";
import {
  CRX_ID_RE,
  apiBase,
  crxToBext,
  crxZipOffset,
  fetchCrx,
  matchToFilter,
} from "../src/os/crx";
import { validateExtension } from "../src/os/extensionPackage";

const EXT_ID = "cjpalhdlnbpafiamejdnhcphjbkeiagm";

async function makeZip(manifest: unknown): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file("manifest.json", JSON.stringify(manifest));
  return zip.generateAsync({ type: "uint8array" });
}

function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

/** CrX3 başlığı: magic(4) version(4) headerLen(4) header → ZIP. */
async function makeCrx3(manifest: unknown, header = new Uint8Array(8)): Promise<ArrayBuffer> {
  const zip = await makeZip(manifest);
  const head = new Uint8Array(12 + header.length);
  head.set([0x43, 0x72, 0x58, 0x33]); // "CrX3"
  const view = new DataView(head.buffer);
  view.setUint32(4, 2, true);
  view.setUint32(8, header.length, true);
  head.set(header, 12);
  return concat(head, zip).buffer as ArrayBuffer;
}

/** CrX2 başlığı: magic(4) version(4) pubkeyLen(4) sigLen(4) pubkey sig → ZIP. */
async function makeCrx2(manifest: unknown): Promise<ArrayBuffer> {
  const zip = await makeZip(manifest);
  const pub = new Uint8Array(4).fill(7);
  const sig = new Uint8Array(2).fill(9);
  const head = new Uint8Array(16);
  head.set([0x43, 0x72, 0x58, 0x32]); // "CrX2"
  const view = new DataView(head.buffer);
  view.setUint32(4, 2, true);
  view.setUint32(8, pub.length, true);
  view.setUint32(12, sig.length, true);
  return concat(concat(concat(head, pub), sig), zip).buffer as ArrayBuffer;
}

const CSS_MANIFEST = {
  manifest_version: 3,
  name: "Fixture Stil",
  version: "1.2.3.4",
  description: "CSS kuralı üreten test uzantısı",
  content_scripts: [
    {
      matches: ["https://mail.google.com/*", "*://*.example.com/*"],
      css: ["body { --fixture: 1; }"],
      js: ["console.log('atlanacak');"],
    },
  ],
  background: { service_worker: "bg.js" },
  action: { default_title: "Fixture" },
};

test("apiBase: node (location yok) aynı köken üs adresi döner", () => {
  assert.equal(apiBase(), "/babelapi");
  assert.ok(CRX_ID_RE.test(EXT_ID));
  assert.ok(!CRX_ID_RE.test("bad-id"));
});

test("crxZipOffset: CrX3 ve CrX2 başlıklarını atlar, bozuk başlığı reddeder", async () => {
  const crx3 = new Uint8Array(await makeCrx3(CSS_MANIFEST));
  const off3 = crxZipOffset(crx3);
  assert.equal(off3, 12 + 8);
  // Offset ZIP'in kendisi: manifest.json okunabilmeli.
  const zip3 = await JSZip.loadAsync(crx3.subarray(off3));
  assert.ok(zip3.file("manifest.json"));

  const crx2 = new Uint8Array(await makeCrx2(CSS_MANIFEST));
  const off2 = crxZipOffset(crx2);
  assert.equal(off2, 16 + 4 + 2);
  const zip2 = await JSZip.loadAsync(crx2.subarray(off2));
  assert.ok(zip2.file("manifest.json"));

  assert.throws(() => crxZipOffset(new Uint8Array(32)), /CRX biçimi/);
});

test("matchToFilter: Chrome kalıpları adres filtrelerine çevrilir", () => {
  assert.deepEqual(matchToFilter("<all_urls>"), { type: "contains", value: "http" });
  assert.deepEqual(matchToFilter("*://*/*"), { type: "contains", value: "http" });
  assert.deepEqual(matchToFilter("*://*.example.com/*"), { type: "domain", value: "example.com" });
  assert.deepEqual(matchToFilter("https://mail.google.com/*"), { type: "host", value: "mail.google.com" });
  assert.deepEqual(matchToFilter("http://foo.example.com:8080/bar/*"), { type: "host", value: "foo.example.com" });
  assert.equal(matchToFilter("https://localhost/*"), null);
});

test("crxToBext: CSS + JS + background → kural modu, doğrulamadan geçer", async () => {
  const { text, notes } = await crxToBext(await makeCrx3(CSS_MANIFEST), EXT_ID);
  const doc = JSON.parse(text) as Record<string, unknown>;
  const check = validateExtension(doc);
  assert.ok(check.ok, check.error?.message);
  assert.equal(doc.format, "babelos.extension");
  assert.equal(doc.id, EXT_ID);
  assert.equal(doc.kind, "rules");
  assert.equal(doc.provider, "Chrome Web Store");
  assert.equal(doc.packageVersion, "1.2.3"); // 4 bölümlü Chrome sürümü kırpılır
  const rules = doc.rules as Array<{ urls: unknown[]; css: string }>;
  assert.equal(rules.length, 1);
  assert.ok(rules[0].css.includes("--fixture"));
  assert.deepEqual(rules[0].urls, [
    { type: "host", value: "mail.google.com" },
    { type: "domain", value: "example.com" },
  ]);
  const joined = notes.join(" · ");
  assert.ok(joined.includes("1 CSS kuralı"), joined);
  assert.ok(joined.includes("atlandı"), joined);
  assert.ok(joined.includes("background"), joined);
  assert.ok(joined.includes("betikleri"), joined);
});

test("crxToBext: <all_urls> kalıbı contains http filtresine çevrilir", async () => {
  const manifest = {
    manifest_version: 3,
    name: "Her Yer",
    version: "0.9",
    content_scripts: [{ matches: ["<all_urls>"], css: [".x { color: red; }"] }],
  };
  const { text } = await crxToBext(await makeCrx3(manifest), EXT_ID);
  const doc = JSON.parse(text) as { rules: Array<{ urls: unknown[] }> };
  assert.deepEqual(doc.rules[0].urls, [{ type: "contains", value: "http" }]);
});

test("crxToBext: yalnız JS varsa betik modu + izin metni üretilir", async () => {
  const manifest = {
    manifest_version: 3,
    name: "Betik Uzantısı",
    version: "2.0",
    content_scripts: [{ matches: ["https://example.com/*"], js: ["document.title = 'x';"] }],
  };
  const { text, notes } = await crxToBext(await makeCrx3(manifest), EXT_ID);
  const doc = JSON.parse(text) as Record<string, unknown>;
  assert.ok(validateExtension(doc).ok);
  assert.equal(doc.kind, "script");
  assert.equal((doc.matches as string[])[0], "example.com");
  assert.ok(String(doc.permissionNote).includes("example.com"));
  assert.ok(notes.join(" ").includes("betik modu"));
});

test("crxToBext: <all_urls> betiği dürüstçe reddedilir", async () => {
  const manifest = {
    manifest_version: 3,
    name: "Global Betik",
    version: "1.0",
    content_scripts: [{ matches: ["<all_urls>"], js: ["1;"] }],
  };
  await assert.rejects(() => makeCrx3(manifest).then((buf) => crxToBext(buf, EXT_ID)), /tüm sitelerde/);
});

test("crxToBext: CSS olmayan + JS olmayan uzantı reddedilir", async () => {
  const manifest = { manifest_version: 3, name: "Boş", version: "1.0" };
  await assert.rejects(() => makeCrx3(manifest).then((buf) => crxToBext(buf, EXT_ID)), /çalıştırılabilir içerik yok/);
});

test("fetchCrx: geçersiz kimlik ağa çıkmadan reddedilir", async () => {
  await assert.rejects(() => fetchCrx("not-an-id"), /Geçersiz uzantı kimliği/);
});
