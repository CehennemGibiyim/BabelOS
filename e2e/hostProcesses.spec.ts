import { expect, test } from "@playwright/test";

test("Monitor web demosunda ana bilgisayar süreçleri uydurmaz", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="monitor"]').click();
  const panel = page.locator("[data-host-processes]");
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("Web demosunda ana bilgisayar süreç listesi yoktur");
  // Demo ortamında sahte host satırlarına Sonlandır düğmesi sunulmaz.
  await expect(panel.getByRole("button", { name: "Sonlandır" })).toHaveCount(0);
});
