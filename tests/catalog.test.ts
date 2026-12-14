import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";

Object.defineProperty(globalThis, "crypto", { configurable: true, value: webcrypto });

const {
  CATALOG_FORMAT,
  entryToManifestJson,
  entryStatusLabel,
  parseCatalog,
  trustSets,
  validateCatalog,
  verifyCatalog,
  verifyEntry,
} = await import("../src/os/catalog");
const { createSampleExtension } = await import("../src/os/extensionSamples");
const { generatePublisherIdentity, signDocument } = await import("../src/os/signing");

const entry = (overrides: Record<string, unknown> = {}) => ({
  id: "temiz-oku",
  tags: ["okuma"],
  blurb: "test",
  manifest: createSampleExtension(0),
  ...overrides,
});
const catalog = (entries: unknown[] = [entry()]) => ({ format: CATALOG_FORMAT, version: 1, name: "Test Mağazası", entries });

test("a valid catalog parses and keeps entry metadata", () => {
  const result = parseCatalog(JSON.stringify(catalog()));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.catalog.name, "Test Mağazası");
  assert.equal(result.catalog.entries.length, 1);
  assert.deepEqual(result.catalog.entries[0].tags, ["okuma"]);
  assert.equal(result.catalog.entries[0].manifest.kind, "rules");
});

test("malformed catalogs are rejected with specific codes", () => {
  assert.equal(parseCatalog("{").error?.code, "json");
  assert.equal(validateCatalog([]).error?.code, "json");
  assert.equal(validateCatalog({ ...catalog(), format: "other" }).error?.code, "format");
  assert.equal(validateCatalog({ ...catalog(), version: 9 }).error?.code, "version");
  assert.equal(validateCatalog({ ...catalog(), name: "" }).error?.code, "fields");
  assert.equal(validateCatalog({ ...catalog(), entries: [] }).error?.code, "entries");
  assert.equal(validateCatalog({ ...catalog(), entries: [entry(), entry()] }).error?.code, "entries");
  assert.equal(validateCatalog({ ...catalog(), entries: [entry({ id: "A B" })] }).error?.code, "entries");
  assert.equal(validateCatalog({ ...catalog(), entries: [entry({ manifest: { format: "x" } })] }).error?.code, "entries");
});

test("a tampered catalog is detected through its signature", async () => {
  const identity = await generatePublisherIdentity("Mağaza Yayıncısı");
  const body = catalog();
  const signed = { ...body, signature: await signDocument(body as unknown as Record<string, unknown>, identity) };
  const text = JSON.stringify(signed);

  const ok = await verifyCatalog(text, new Set([identity.keyId]), new Set());
  assert.equal(ok.status, "trusted");
  assert.equal(ok.signer, "Mağaza Yayıncısı");

  const tampered = JSON.stringify({ ...signed, entries: [entry({ id: "baska" })] });
  assert.equal((await verifyCatalog(tampered, new Set([identity.keyId]), new Set())).status, "invalid");

  assert.equal((await verifyCatalog(text, new Set(), new Set([identity.keyId]))).status, "revoked");
  assert.equal((await verifyCatalog(JSON.stringify(body), new Set(), new Set())).status, "unsigned");
});

test("an entry signature is not mistaken for a catalog signature", async () => {
  const publisher = await generatePublisherIdentity("Eklenti Yazarı");
  const manifest = createSampleExtension(2) as unknown as Record<string, unknown>;
  const signedManifest = { ...manifest, signature: await signDocument(manifest, publisher) };
  // Catalog itself is unsigned, but the entry carries a signature.
  const text = JSON.stringify(catalog([entry({ manifest: signedManifest })]));
  const result = await verifyCatalog(text, new Set([publisher.keyId]), new Set());
  assert.equal(result.status, "unsigned", "entry signatures must not sign the catalog");

  // A malformed top-level signature block is still refused, not downgraded to "unsigned".
  const broken = JSON.stringify({ ...catalog(), signature: { alg: "ecdsa-p256-sha256", publicKey: "AAAA", signature: "AAAA", signer: "x" } });
  const brokenResult = await verifyCatalog(broken, new Set(), new Set());
  assert.equal(brokenResult.status, "invalid");
});

test("entries keep their own signatures so the store cannot fake them", async () => {
  const publisher = await generatePublisherIdentity("Eklenti Yazarı");
  const manifest = createSampleExtension(1) as unknown as Record<string, unknown>;
  const signedManifest = { ...manifest, signature: await signDocument(manifest, publisher) };
  const result = parseCatalog(JSON.stringify(catalog([entry({ manifest: signedManifest })])));
  assert.equal(result.ok, true);
  if (!result.ok) return;

  const record = result.catalog.entries[0];
  const { trustedKeys, revokedKeys } = trustSets([{ keyId: publisher.keyId }], []);
  assert.equal((await verifyEntry(record, trustedKeys, revokedKeys)).status, "trusted");

  // Store entry text round-trips the manifest, signature intact.
  const text = entryToManifestJson(record);
  const parsedBack = JSON.parse(text);
  assert.deepEqual(parsedBack.signature, signedManifest.signature);

  // A store that swaps the manifest body without re-signing is caught.
  const swapped = { ...record, manifest: { ...record.manifest, desc: "değiştirildi" } };
  assert.equal((await verifyEntry(swapped as never, trustedKeys, revokedKeys)).status, "invalid");
});

test("entry status labels are honest for every verification state", () => {
  assert.match(entryStatusLabel({ status: "trusted", signer: "A" }), /güvenilir/);
  assert.match(entryStatusLabel({ status: "valid", signer: "A" }), /güvenilmiyor/);
  assert.match(entryStatusLabel({ status: "revoked" }), /iptal/);
  assert.match(entryStatusLabel({ status: "invalid" }), /geçersiz/);
  assert.match(entryStatusLabel({ status: "unsigned" }), /imzasız/);
});
