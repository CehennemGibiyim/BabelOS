import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/* Erişilebilirlik taraması — CI'da (browser-tests) koşar; yerel Playwright
   engellidir. Kapsam: ana masaüstü ilk açılış yüzeyi. Etki eşiği:
   critical + serious (minor/moderate bilinçli olarak geçilir — ölçülü matris). */

test("ana masaüstünde kritik/serious erişilebilirlik ihlali yok", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "axe taraması tek tarayıcıda koşar (üç tekrar gereksiz)");

  await page.goto("./");
  await expect(page.locator(".desktop")).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  const bad = results.violations.filter(
    (v) => v.impact === "critical" || v.impact === "serious",
  );

  // Hata mesajında ihlal kimliği + düğüm sayısı olsun: CI log'da ne
  // kırıldığı tek bakışta görünsün (log erişimi kısıtlı).
  expect(
    bad.map((v) => `${v.id} (${v.impact}, ${v.nodes.length} düğüm): ${v.help}`),
  ).toEqual([]);
});

test("Ayarlar penceresi de kritik/serious ihlal içermiyor", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "axe taraması tek tarayıcıda koşar");

  await page.goto("./");
  await expect(page.locator(".desktop")).toBeVisible();
  await page.locator('.dock-button[data-app="settings"]').click();
  const dialog = page.getByRole("dialog", { name: "Ayarlar" });
  await expect(dialog).toBeVisible();

  const results = await new AxeBuilder({ page }).include('[role="dialog"]').analyze();
  const bad = results.violations.filter(
    (v) => v.impact === "critical" || v.impact === "serious",
  );
  expect(
    bad.map((v) => `${v.id} (${v.impact}, ${v.nodes.length} düğüm): ${v.help}`),
  ).toEqual([]);
});
