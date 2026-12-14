import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import {
  b64ToBytes,
  bytesToB64,
  canonical,
  generatePublisherIdentity,
  keyIdFor,
  parsePublisherKeyFile,
  publisherKeyFile,
  publisherKeyMatches,
  signDocument,
  signedPayload,
  verifyDocument,
} from "../src/os/signing";
import { createPackage } from "../src/os/appPackage";

// Node 26 exposes WebCrypto globally, but pin it explicitly for deterministic tests.
Object.defineProperty(globalThis, "crypto", { configurable: true, value: webcrypto });

const app = () => createPackage({ id: "imza-testi", name: "İmza Testi", html: "<!doctype html><h1>imza</h1>", provider: "test" }).app!;

test("base64 round-trips arbitrary bytes", () => {
  for (const size of [0, 1, 2, 3, 4, 31, 65, 64]) {
    const bytes = new Uint8Array(Array.from({ length: size }, (_, i) => (i * 37 + 11) % 256));
    const back = b64ToBytes(bytesToB64(bytes));
    assert.deepEqual(Array.from(back!), Array.from(bytes));
  }
  assert.equal(b64ToBytes("!!!!"), null);
  assert.equal(b64ToBytes("AAA"), null);
});

test("canonical JSON is order-independent and drops undefined", () => {
  assert.equal(canonical({ b: 1, a: [{ z: 2, y: 3 }] }), '{"a":[{"y":3,"z":2}],"b":1}');
  assert.equal(canonical({ a: 1, b: undefined }), canonical({ a: 1 }));
  assert.equal(canonical("é"), "\"é\"");
});

test("signing payload never covers the signature field", () => {
  const withSig = new TextDecoder().decode(signedPayload({ a: 1, signature: { anything: true } }));
  const without = new TextDecoder().decode(signedPayload({ a: 1 }));
  assert.equal(withSig, without);
});

test("a signed package verifies, and a tampered package is rejected", async () => {
  const identity = await generatePublisherIdentity("Babel Studios");
  const doc = { ...app() } as Record<string, unknown>;
  const signed = { ...doc, signature: await signDocument(doc, identity) };

  const valid = await verifyDocument(signed);
  assert.equal(valid.status, "valid");
  assert.equal(valid.signer, "Babel Studios");
  assert.equal(valid.keyId, identity.keyId);

  const trusted = await verifyDocument(signed, new Set([identity.keyId]));
  assert.equal(trusted.status, "trusted");

  const tampered = { ...signed, html: "<!doctype html><h1>başka içerik</h1>" };
  assert.equal((await verifyDocument(tampered)).status, "invalid");

  const renamed = { ...signed, name: "Başka İsim" };
  assert.equal((await verifyDocument(renamed)).status, "invalid");
});

test("unsigned and structurally broken signatures are distinguished", async () => {
  assert.equal((await verifyDocument({ ...app() } as Record<string, unknown>)).status, "unsigned");
  assert.equal((await verifyDocument({ html: "x", signature: "nope" })).status, "invalid");
  assert.equal((await verifyDocument({ html: "x", signature: { alg: "rsa", publicKey: "", signature: "", signer: "x" } })).status, "invalid");
  const identity = await generatePublisherIdentity("A");
  const doc = { html: "x" };
  const block = await signDocument(doc, identity);
  assert.equal((await verifyDocument({ html: "x", signature: { ...block, signature: bytesToB64(new Uint8Array(64)) } })).status, "invalid");
  assert.equal((await verifyDocument({ html: "x", signature: { ...block, keyId: "0".repeat(32) } })).status, "invalid");
  assert.equal((await verifyDocument({ html: "x", signature: { ...block, publicKey: bytesToB64(new Uint8Array(65)) } })).status, "invalid");
});

test("publisher key files round-trip and detect a mismatched fingerprint", async () => {
  const identity = await generatePublisherIdentity("Yayıncı");
  const file = publisherKeyFile(identity);
  const parsed = parsePublisherKeyFile(JSON.stringify(file));
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.key.keyId, identity.keyId);
    assert.equal(await publisherKeyMatches(parsed.key), true);
    assert.equal(await publisherKeyMatches({ ...parsed.key, keyId: "f".repeat(32) }), false);
  }
  assert.equal(parsePublisherKeyFile("{").ok, false);
  assert.equal(parsePublisherKeyFile(JSON.stringify({ format: "other" })).ok, false);
  assert.equal(parsePublisherKeyFile(JSON.stringify({ ...file, publicKey: "AAAA" })).ok, false);
  assert.equal((await keyIdFor(b64ToBytes(identity.publicKey)!)).length, 32);
});

test("a revoked key still fails verification even with a valid signature", async () => {
  const identity = await generatePublisherIdentity("İptal Edilen");
  const doc = { html: "x" } as Record<string, unknown>;
  const signed = { ...doc, signature: await signDocument(doc, identity) };
  const revoked = new Set([identity.keyId]);
  const result = await verifyDocument(signed, new Set([identity.keyId]), revoked);
  assert.equal(result.status, "revoked");
  assert.equal(result.signer, "İptal Edilen");
  assert.match(result.reason ?? "", /iptal/i);
  // Revocation must win over trust, and other keys stay unaffected.
  const other = await generatePublisherIdentity("Başka");
  const otherSigned = { ...doc, signature: await signDocument(doc, other) };
  assert.equal((await verifyDocument(signed, new Set(), revoked)).status, "revoked");
  assert.equal((await verifyDocument(otherSigned, new Set(), revoked)).status, "valid");
});
