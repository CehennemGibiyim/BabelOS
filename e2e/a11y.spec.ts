import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/* Erişilebilirlik taraması — CI'da (browser-tests) koşar; yerel Playwright
   engellidir. Kapsam: ana masaüstü + Ayarlar ilk açılış yüzeyleri. Etki
   eşiği: critical + serious (minor/moderate bilinçli olarak geçilir —
   ölçülü matris). Tek test: worker yükünü artırmamak için yüzeyler
   sırayla taranır (voice/ses testi timing'i etkilenmesin). */

test("kritik/serious erişilebilirlik ihlali yok (masaüstü + Ayarlar)", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "axe taraması tek tarayıcıda koşar (üç tekrar gereksiz)");

  const violationsOf = (results: Awaited<ReturnType<AxeBuilder["analyze"]>>) =>
    results.violations
      .filter((v) => v.impact === "critical" || v.impact === "serious")
      .map((v) => `${v.id} (${v.impact}, ${v.nodes.length} düğüm): ${v.help}`);

  // Avoid sampling opacity halfway through the desktop/window entrance animations.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  await expect(page.locator(".desktop")).toBeVisible();

  // Yüzey 1: ana masaüstü.
  const desktop = await new AxeBuilder({ page }).analyze();
  expect(violationsOf(desktop)).toEqual([]);

  // Yüzey 2: Ayarlar penceresi (dialog scope).
  await page.locator('.dock-button[data-app="settings"]').click();
  const dialog = page.getByRole("dialog", { name: "Ayarlar" });
  await expect(dialog).toBeVisible();
  const settings = await new AxeBuilder({ page }).include('[role="dialog"]').analyze();
  expect(violationsOf(settings)).toEqual([]);
});
