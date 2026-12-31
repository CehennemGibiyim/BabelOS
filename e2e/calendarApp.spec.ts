import { expect, test } from "@playwright/test";

/* Bağımsız Takvim uygulaması: baloncuk çekirdeği pencere içinde,
   ay/hafta/yıl görünümleri; dünya saati + sayaç pencerede yok. */

test("Takvim uygulaması ayrı pencerede açılır ve görünüm değiştirir", async ({ page }) => {
  await page.goto("./");
  await page.locator(".launcher-button").click();
  await page.locator(".launcher-search input").fill("Takvim");
  await page.locator(".launcher-app").first().click();

  const win = page.getByRole("dialog", { name: "Takvim" }).first();
  await expect(win).toBeVisible();

  // Varsayılan ay görünümü: gün düğmeleri ve seçili tarih satırı var.
  await expect(win.locator("[data-day]")).not.toHaveCount(0);
  await expect(win.locator("[data-selected-date]")).toBeVisible();
  // Gömülü kipte baloncuğa özgü sayaç/dünya saati gösterilmez.
  await expect(win.locator("[data-tray-timer]")).toHaveCount(0);

  // Hafta görünümü: 7 gün.
  await win.locator("[data-cal-mode='week']").click();
  await expect(win.locator("[data-week-grid] [data-day]")).toHaveCount(7);

  // Yıl görünümü: 12 ay.
  await win.locator("[data-cal-mode='year']").click();
  await expect(win.locator("[data-year-grid] [data-month]")).toHaveCount(12);

  // Ay görünümüne dön; bugünün düğmesi işaretli.
  await win.locator("[data-cal-mode='month']").click();
  await expect(win.locator("[data-today='true']")).toHaveCount(1);
});
