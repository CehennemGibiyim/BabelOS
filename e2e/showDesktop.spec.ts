import { expect, test } from "@playwright/test";

/* Super+D: etkin masaüstündeki pencereleri küçültür (opacity 0);
   tekrar basınca gizlenenleri geri getirir. Sonradan açılan pencere
   yerinde kalır. */

test("Super+D masaüstünü gösterir ve geri getirir", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="files"]').click();
  await page.locator('.dock-button[data-app="writer"]').click();

  const files = page.locator('[data-window-id^="files-"]').first();
  const writer = page.locator('[data-window-id^="writer-"]').first();
  await expect(files).toHaveCSS("opacity", "1");
  await expect(writer).toHaveCSS("opacity", "1");

  const superD = async () => {
    await page.keyboard.down("Meta");
    await page.keyboard.press("d");
    await page.keyboard.up("Meta");
  };

  await superD();
  await expect(files).toHaveCSS("opacity", "0");
  await expect(writer).toHaveCSS("opacity", "0");

  // Gizliyken açılan yeni pencere geri getirmede yerinde kalır.
  await page.locator('.dock-button[data-app="monitor"]').click();
  const monitor = page.locator('[data-window-id^="monitor-"]').first();
  await expect(monitor).toHaveCSS("opacity", "1");
  await expect(files).toHaveCSS("opacity", "0");

  await superD();
  await expect(files).toHaveCSS("opacity", "1");
  await expect(writer).toHaveCSS("opacity", "1");
  await expect(monitor).toHaveCSS("opacity", "1");
});
