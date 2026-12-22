import test from "node:test";
import assert from "node:assert/strict";
import { cleanSetupUserName, resolveOnboardingCompleted } from "../src/os/onboarding";

/* İlk açılış sihirbazı (OOBE): tamamlanma bayrağı çözümü + kullanıcı adı doğrulama. */

test("onboarding: taze kurulum sihirbazı bekler, eski kurulum zorlanmaz", () => {
  assert.equal(resolveOnboardingCompleted(null), false, "kayıt yoksa taze kurulum");
  assert.equal(resolveOnboardingCompleted(undefined), false);
  assert.equal(resolveOnboardingCompleted("çöp"), false);
  assert.equal(resolveOnboardingCompleted({}), true, "alan yoksa eski kurulum sayılır");
  assert.equal(resolveOnboardingCompleted({ user: "babel" }), true);
  assert.equal(resolveOnboardingCompleted({ onboardingCompleted: false }), false, "açık false korunur (yarım kurulum)");
  assert.equal(resolveOnboardingCompleted({ onboardingCompleted: true }), true);
  assert.equal(resolveOnboardingCompleted({ onboardingCompleted: "evet" }), true, "bozuk değer eski kurulum sayılır");
});

test("onboarding: kullanıcı adı temizlenir ve doğrulanır", () => {
  assert.equal(cleanSetupUserName("babel"), "babel");
  assert.equal(cleanSetupUserName("  Deniz   Yılmaz "), "Deniz Yılmaz", "boşluklar tek boşluğa iner");
  assert.equal(cleanSetupUserName(""), null);
  assert.equal(cleanSetupUserName("   "), null);
  assert.equal(cleanSetupUserName("a/b"), null, "yol ayracı yasak");
  assert.equal(cleanSetupUserName("a:b"), null);
  assert.equal(cleanSetupUserName("a|b"), null);
  assert.equal(cleanSetupUserName("x".repeat(24)), "x".repeat(24), "24 karakter geçer");
  assert.equal(cleanSetupUserName("x".repeat(25)), null, "25 karakter geçersiz");
});
