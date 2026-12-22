import { expect, test } from "@playwright/test";

test("sistem tepsisi göstergeleri ve ayrıntı baloncuğu çalışır", async ({ page }) => {
  await page.goto("./");
  const tray = page.locator("[data-tray]");
  await expect(tray).toBeVisible();
  await expect(tray).toContainText(/\d{2}:\d{2}/);
  await expect(tray.locator("[data-babeld-tray]")).toHaveAttribute("data-state", "web");

  await page.locator("[data-tray-toggle]").click();
  const popover = page.locator("[data-tray-popover]");
  await expect(popover).toBeVisible();
  await expect(popover).toContainText("web demosunda yok");
  await expect(popover).toContainText("Ağ");

  await page.locator("[data-tray-toggle]").click();
  await expect(popover).toHaveCount(0);
});
