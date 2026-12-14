import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";

Object.defineProperty(globalThis, "crypto", { configurable: true, value: webcrypto });

// Minimal localStorage so the zustand stores can be imported in Node.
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

const { generatePublisherIdentity } = await import("../src/os/signing");
const trust = await import("../src/os/trust");

/** Tests must not leak revocation/trust state into each other. */
function resetTrust() {
  memory.clear();
  trust.useTrust.setState({ identity: null, trusted: [], revoked: [] });
}

test("revoking a key blocks its packages and drops trust", async () => {
  resetTrust();
  const identity = await generatePublisherIdentity("İptal Testi");
  trust.useTrust.getState().trustKey({ format: "babelos.publisher-key", version: 1, name: identity.name, publicKey: identity.publicKey, keyId: identity.keyId });
  assert.equal(trust.useTrust.getState().trusted.length, 1);

  const result = trust.useTrust.getState().revokeKey({ keyId: identity.keyId, name: identity.name });
  assert.equal(result.ok, true);
  assert.equal(trust.useTrust.getState().revoked.length, 1);
  assert.equal(trust.useTrust.getState().trusted.length, 0, "revoked key must lose trust");

  // Re-revoking is a no-op, not a duplicate entry.
  assert.equal(trust.useTrust.getState().revokeKey({ keyId: identity.keyId, name: identity.name }).ok, false);
  assert.equal(trust.useTrust.getState().revoked.length, 1);

  // Unrevoking removes the block but never silently restores trust.
  trust.useTrust.getState().unrevoke(identity.keyId);
  assert.equal(trust.useTrust.getState().revoked.length, 0);
  assert.equal(trust.useTrust.getState().trusted.length, 0);
});

test("revocation files are signed, imported and cannot be forged to revoke others", async () => {
  resetTrust();
  const identity = await generatePublisherIdentity("Yayıncı A");
  const victim = await generatePublisherIdentity("Kurban B");
  const file = await trust.signRevocationFile(
    trust.createRevocationFile(identity, [{ keyId: identity.keyId, name: identity.name }]),
    identity,
  );
  assert.ok(file.signature);
  const imported = await trust.importRevocationFile(JSON.stringify(file));
  assert.equal(imported.ok, true);
  assert.equal(imported.added, 1);
  assert.match(imported.message, /imza doğrulandı/);
  assert.ok(trust.useTrust.getState().revoked.some((entry) => entry.keyId === identity.keyId));

  // A file claiming to revoke a key without a valid signature is applied only as untrusted data…
  const unsigned = trust.createRevocationFile(victim, [{ keyId: victim.keyId, name: victim.name }]);
  const importedUnsigned = await trust.importRevocationFile(JSON.stringify(unsigned));
  assert.equal(importedUnsigned.ok, true);
  assert.match(importedUnsigned.message, /imza doğrulanmadı/);

  // …and a tampered signature is reported as unverified, never as trusted.
  const third = await generatePublisherIdentity("Üçüncü C");
  const tampered = { ...file, keys: [{ keyId: third.keyId, name: "sahte" }] };
  const importedTampered = await trust.importRevocationFile(JSON.stringify(tampered));
  assert.match(importedTampered.message, /imza doğrulanmadı/);
});

test("malformed revocation files are rejected", async () => {
  resetTrust();
  assert.equal((await trust.importRevocationFile("{")).ok, false);
  assert.equal((await trust.importRevocationFile(JSON.stringify({ format: "other", version: 1, keys: [] }))).ok, false);
  assert.equal((await trust.importRevocationFile(JSON.stringify({ format: "babelos.revocations", version: 1, keys: [] }))).ok, false);
  assert.equal((await trust.importRevocationFile(JSON.stringify({ format: "babelos.revocations", version: 2, keys: [{ keyId: "a".repeat(32), name: "x" }] }))).ok, false);
});
