import { expect, test } from "@playwright/test";

/* Saat baloncuğu takvimi: saate tıklamak ay ızgarasını açar; bugün
   vurgulanır, önceki/sonraki ay ve gün seçimi çalışır. */

test("saate tıklamak ay takvimini açar; bugün vurgulanır, aylar gezilir", async ({ page }) => {
  await page.goto("./");
  await page.locator("[data-clock-button]").click();

  const cal = page.locator("[data-calendar]");
  await expect(cal).toBeVisible();
  await expect(cal.locator("[data-today]")).toHaveCount(1);

  const title = cal.locator("[data-calendar-title]");
  const firstTitle = (await title.textContent()) ?? "";
  expect(firstTitle).toContain(String(new Date().getFullYear()));

  // Sonraki ay: başlık değişir, ızgara o ayın günlerini taşır.
  await cal.getByRole("button", { name: "Sonraki ay" }).click();
  await expect(title).not.toHaveText(firstTitle);
  await expect(cal.locator('[data-day$="-01"]')).toHaveCount(1);

  // Önceki ay: ilk görünüme döner.
  await cal.getByRole("button", { name: "Önceki ay" }).click();
  await expect(title).toHaveText(firstTitle);

  // Gün seçimi tek hücreye işaretlenir.
  await cal.locator('[data-day$="-15"]').first().click();
  await expect(cal.locator("[data-selected='true']")).toHaveCount(1);

  // Saate tekrar tıklamak baloncuğu kapatır.
  await page.locator("[data-clock-button]").click();
  await expect(cal).toHaveCount(0);
});
