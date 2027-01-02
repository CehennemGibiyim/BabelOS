import { expect, test } from "@playwright/test";

/* Bağımsız Saat uygulaması: canlı yerel saat başlığı + baloncuk
   sayaçları (geri sayım hazır çipleri, kronometre sekmesi) pencerede. */

test("Saat uygulaması ayrı pencerede açılır ve sayaçlar çalışır", async ({ page }) => {
  await page.goto("./");
  await page.locator(".launcher-button").click();
  await page.locator(".launcher-search input").fill("Saat");
  await page.locator(".launcher-app").first().click();

  const win = page.getByRole("dialog", { name: "Saat" }).first();
  await expect(win).toBeVisible();

  // Canlı yerel saat: saat:dakika:saniye biçiminde.
  await expect(win.getByTestId("clock-local-time")).toHaveText(/^\d{2}:\d{2}:\d{2}/);

  const timer = win.locator("[data-tray-timer]");
  await expect(timer).toBeVisible();

  // 1 dk hazır çipi sayacı başlatır; iptal girişe döndürür.
  await timer.locator('[data-timer-preset="1"]').click();
  const remaining = timer.locator("[data-timer-remaining]");
  await expect(remaining).toBeVisible();
  await expect(remaining).toHaveText(/^01:00$|^00:5[0-9]$/);
  await timer.locator("[data-timer-cancel]").click();
  await expect(timer.locator("[data-timer-minutes]")).toBeVisible();

  // Kronometre sekmesi de aynı pencerede.
  await timer.locator('[data-timer-mode="stopwatch"]').click();
  await expect(timer.locator("[data-stopwatch-elapsed]")).toBeVisible();
});
