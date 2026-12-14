import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";

Object.defineProperty(globalThis, "crypto", { configurable: true, value: webcrypto });

const memory = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => { memory.set(key, value); },
    removeItem: (key: string) => { memory.delete(key); },
    clear: () => memory.clear(),
  },
});

const { generatePublisherIdentity, verifyDocument } = await import("../src/os/signing");
const { createSampleExtension } = await import("../src/os/extensionSamples");
const { validateExtension, serializeExtension, parseExtension } = await import("../src/os/extensionPackage");

/** Aynı imza akışını eklenti gövdesi üzerinde uygular. */
async function sign(manifest: Record<string, unknown>, identity: Awaited<ReturnType<typeof generatePublisherIdentity>>) {
  const body = { ...manifest };
  delete body.signature;
  const { signDocument } = await import("../src/os/signing");
  return { ...manifest, signature: await signDocument(body, identity) };
}

test("a signed extension verifies and survives serialization", async () => {
  const identity = await generatePublisherIdentity("Eklenti Yayıncısı");
  const manifest = createSampleExtension(0) as unknown as Record<string, unknown>;
  const signed = await sign(manifest, identity);
  const parsed = parseExtension(serializeExtension(signed as never));
  assert.equal(parsed.ok, true);
  assert.ok(parsed.extension?.signature);
  const verification = await verifyDocument(parsed.extension as unknown as Record<string, unknown>);
  assert.equal(verification.status, "valid");
  assert.equal(verification.signer, "Eklenti Yayıncısı");
  const trusted = await verifyDocument(parsed.extension as unknown as Record<string, unknown>, new Set([identity.keyId]));
  assert.equal(trusted.status, "trusted");
});

test("tampering with any extension field breaks the signature", async () => {
  const identity = await generatePublisherIdentity("Eklenti Yayıncısı");
  const signed = await sign(createSampleExtension(0) as unknown as Record<string, unknown>, identity);
  for (const change of [{ name: "Başka" }, { desc: "değişti" }, { id: "baska-kimlik" }]) {
    const tampered = { ...signed, ...change };
    assert.equal((await verifyDocument(tampered)).status, "invalid", JSON.stringify(change));
  }
  // Changing a rule's CSS also invalidates it: the whole manifest is signed.
  const rules = JSON.parse(JSON.stringify(signed.rules));
  rules[0].css = "body{display:none}";
  assert.equal((await verifyDocument({ ...signed, rules })).status, "invalid");
});

test("a revoked key makes a signed extension unacceptable", async () => {
  const identity = await generatePublisherIdentity("İptal");
  const signed = await sign(createSampleExtension(1) as unknown as Record<string, unknown>, identity);
  const result = await verifyDocument(signed, new Set([identity.keyId]), new Set([identity.keyId]));
  assert.equal(result.status, "revoked");
});

test("a signature block with a malformed type is refused by the extension validator", () => {
  const manifest = createSampleExtension(0) as unknown as Record<string, unknown>;
  const bad = validateExtension({ ...manifest, signature: "string" });
  assert.equal(bad.ok, false);
  assert.equal(bad.error?.code, "fields");
});

test("verification must use the raw document, not the normalized manifest", async () => {
  // Regression: parseExtension() fills defaults (createdAt, provider, icon).
  // Verifying the normalized object invalidates a signature made over the raw JSON.
  const identity = await generatePublisherIdentity("Ham JSON");
  const raw = {
    format: "babelos.extension", version: 1, id: "ham-json", name: "Ham JSON", kind: "rules",
    rules: [{ id: "ana", label: "Ana", urls: [{ type: "domain", value: "example.com" }] }],
  } as Record<string, unknown>;
  const signedRaw = await sign(raw, identity);
  const text = JSON.stringify(signedRaw);

  const parsed = parseExtension(text);
  assert.equal(parsed.ok, true);
  // Normalization added fields the signature never covered…
  assert.notDeepEqual(Object.keys(parsed.extension!).sort(), Object.keys(signedRaw).sort());
  // …so verifying the normalized object fails…
  assert.equal((await verifyDocument(parsed.extension as unknown as Record<string, unknown>)).status, "invalid");
  // …while the raw document verifies. Install code must therefore verify raw JSON.
  const { parseJsonObject } = await import("../src/os/signing");
  const rawDocument = parseJsonObject(text)!;
  assert.equal((await verifyDocument(rawDocument)).status, "valid");
});
