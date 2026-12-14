import test from "node:test";
import assert from "node:assert/strict";

const {
  activeRuleExtensions,
  appPolicyReason,
  desktopSyncPlan,
  extensionPolicyReason,
  policyStatusLabel,
  scriptConsentText,
  signerKeyIdFrom,
} = await import("../src/os/extensionPolicy");

/** 32 hex karakterlik gerçekçi bir parmak izi üretir. */
const keyId = (seed: string) => seed.repeat(32).slice(0, 32);
const REVOKED = keyId("a");
const OTHER = keyId("b");

test("a revoked publisher key stops an extension that was installed earlier", () => {
  const signed = { kind: "rules" as const, signatureState: "valid" as const, signerKeyId: REVOKED, enabled: true };
  assert.equal(extensionPolicyReason(signed, new Set()), null);
  assert.equal(extensionPolicyReason(signed, new Set([REVOKED])), "key-revoked");

  // An extension signed by another key is unaffected.
  const other = { ...signed, signerKeyId: OTHER };
  assert.equal(extensionPolicyReason(other, new Set([REVOKED])), null);
  // Revocation wins even for a trusted signature.
  const trusted = { ...signed, signatureState: "trusted" as const };
  assert.equal(extensionPolicyReason(trusted, new Set([REVOKED])), "key-revoked");
});

test("unsigned extensions and apps are never blocked by revocation", () => {
  assert.equal(extensionPolicyReason({ kind: "script" }, new Set([REVOKED])), null);
  assert.equal(appPolicyReason({ signature: "unsigned", signerKeyId: REVOKED }, new Set([REVOKED])), null);
  assert.equal(appPolicyReason({}, new Set([REVOKED])), null);
});

test("a signed record without a stored fingerprint fails closed", () => {
  // Older installs (before fingerprints were stored) are signed but unverifiable,
  // so they must not run; the user is told to reinstall.
  assert.equal(extensionPolicyReason({ kind: "rules", signatureState: "trusted" }, new Set()), "signature-missing");
  assert.equal(extensionPolicyReason({ kind: "rules", signatureState: "valid", signerKeyId: "not-hex" }, new Set()), "signature-missing");
  assert.equal(appPolicyReason({ signature: "trusted" }, new Set()), "signature-missing");

  const now = { kind: "rules" as const, signatureState: "valid" as const, signerKeyId: OTHER };
  assert.equal(extensionPolicyReason(now, new Set()), null);
  assert.equal(appPolicyReason({ signature: "valid", signerKeyId: OTHER }, new Set()), null);
});

test("rules from disabled or revoked extensions are not applied to a page", () => {
  const live = { kind: "rules" as const, signatureState: "valid" as const, signerKeyId: OTHER, enabled: true, id: "live" };
  const disabled = { ...live, id: "disabled", enabled: false };
  const revoked = { ...live, id: "revoked", signerKeyId: REVOKED };
  const anonymous = { kind: "rules" as const, enabled: true, id: "anonymous" };
  const picked = activeRuleExtensions([live, disabled, revoked, anonymous], new Set([REVOKED]));
  assert.deepEqual(picked.map((entry) => entry.id), ["live", "anonymous"]);
});

test("the signing key fingerprint is only kept for verified signatures", () => {
  assert.equal(signerKeyIdFrom({ status: "trusted", keyId: REVOKED }), REVOKED);
  assert.equal(signerKeyIdFrom({ status: "valid", keyId: REVOKED }), REVOKED);
  assert.equal(signerKeyIdFrom({ status: "unsigned" }), undefined);
  assert.equal(signerKeyIdFrom({ status: "invalid", keyId: REVOKED }), undefined);
  assert.equal(signerKeyIdFrom({ status: "revoked", keyId: REVOKED }), undefined);
  assert.equal(signerKeyIdFrom({ status: "valid", keyId: "bozuk" }), undefined);
});

test("script consent text is identical for the store and the file picker", () => {
  const text = scriptConsentText("Betik", "yalnızca başlığı değiştirir");
  assert.match(text, /^Betik\n\n/);
  assert.match(text, /yalnızca başlığı değiştirir/);
  assert.match(text, /kurmak istiyor musun\?/);
  // Missing notes fall back to a readable warning instead of an empty line.
  assert.match(scriptConsentText("Sessiz"), /kod enjekte eder/);
  assert.match(scriptConsentText("Sessiz", "   "), /kod enjekte eder/);
});

test("policy labels explain why an extension stopped running", () => {
  assert.match(policyStatusLabel("key-revoked"), /iptal/);
  assert.match(policyStatusLabel("signature-missing"), /doğrulanamıyor/);
});

test("desktop sync plan stops revoked and user-disabled script extensions", () => {
  const script = (id: string, extra: Record<string, unknown> = {}) => ({ id, kind: "script" as const, enabled: true, ...extra });
  const plan = desktopSyncPlan([
    script("a", { signatureState: "valid" as const, signerKeyId: REVOKED }),
    script("b", { enabled: false }),
    script("c"),
    // Kural eklentileri köprüye gitmez; plan yalnızca betikleri içerir.
    { id: "r", kind: "rules" as const, enabled: true, signatureState: "valid" as const, signerKeyId: REVOKED },
  ], new Set([REVOKED]));
  assert.deepEqual(plan.revokedKeyIds, [REVOKED]);
  assert.deepEqual(plan.scriptEnabled, [
    { id: "a", enabled: false },
    { id: "b", enabled: false },
    { id: "c", enabled: true },
  ]);
});

test("desktop sync plan fails closed for signed scripts without a fingerprint", () => {
  const plan = desktopSyncPlan(
    [{ id: "x", kind: "script" as const, enabled: true, signatureState: "valid" as const }],
    new Set(),
  );
  // Parmak izi yoksa iptal uygulanamaz; eklenti yine de çalıştırılmaz.
  assert.deepEqual(plan.scriptEnabled, [{ id: "x", enabled: false }]);
  // İmzasız betik etkilenmez.
  const unsigned = desktopSyncPlan([{ id: "u", kind: "script" as const, enabled: true }], new Set());
  assert.deepEqual(unsigned.scriptEnabled, [{ id: "u", enabled: true }]);
});
