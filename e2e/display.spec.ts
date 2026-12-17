import { expect, test } from "@playwright/test";

/* Ekran paneli (İş 40): çözünürlük (düzen) seçimi etkin ölçeği ve etkin
   çözünürlüğü belirler; masaüstü simge boyutu değişir. */

test("Ekran paneli: çözünürlük seçimi etkin düzeni değiştirir", async ({ page }) => {
  await page.goto("./");
  const vw = await page.evaluate(() => window.innerWidth);
  // Pencere 1920 hedefine yetişmeli (ölçek ≥ 0.5): masaüstü 1280 ✓, mobil ~390 atlanır.
  test.skip(vw < 1000, `pencere çok dar: ${vw}px`);

  await page.locator('.desktop-shortcut[data-app="control"]').click();
  const cp = page.getByRole("dialog", { name: "Denetim Masası" }).first();
  await expect(cp).toBeVisible();
  await cp.getByRole("button", { name: "Ekran", exact: true }).click();

  // Pencere boyutu görünür.
  await expect(cp.locator("[data-screen-window-size]")).toContainText("×");

  // 1920×1080 seç → etkin çözünürlük tam 1920×1080 (ölçek = pencere/1920).
  await cp.getByRole("button", { name: "1920×1080", exact: true }).click();
  await expect(cp.locator("[data-screen-effective]")).toContainText("1920×1080");
  const scale = await cp.locator("[data-screen-scale]").textContent();
  expect(Number.parseInt(scale ?? "0", 10)).toBeLessThan(100);

  // Önerilen (ölçek 1) → etkin çözünürlük pencereye döner.
  await cp.getByRole("button", { name: "Önerilen", exact: true }).click();
  await expect(cp.locator("[data-screen-scale]")).toHaveText("100%");
  await expect(cp.locator("[data-screen-effective]")).toContainText(`${vw}×`);
});

test("Ekran paneli: masaüstü simge boyutu değişir", async ({ page }) => {
  await page.goto("./");
  await expect(page.locator('.desktop-icons[data-iconsize="medium"]')).toBeVisible();

  await page.locator('.desktop-shortcut[data-app="control"]').click();
  const cp = page.getByRole("dialog", { name: "Denetim Masası" }).first();
  await cp.getByRole("button", { name: "Ekran", exact: true }).click();
  await cp.getByRole("button", { name: "Büyük", exact: true }).click();
  await expect(page.locator('.desktop-icons[data-iconsize="large"]')).toBeVisible();

  await cp.getByRole("button", { name: "Küçük", exact: true }).click();
  await expect(page.locator('.desktop-icons[data-iconsize="small"]')).toBeVisible();
});
