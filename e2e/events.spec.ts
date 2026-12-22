import { expect, test } from "@playwright/test";

test("Olay Görüntüleyicisi web demosunda dürüstçe kullanılamaz gösterir", async ({ page }) => {
  await page.goto("./");
  await page.getByTitle("Denetim Masası").click();
  await page.locator(".cp-nav-item", { hasText: "Olay Görüntüleyicisi" }).click();

  const panel = page.locator("[data-events-panel]");
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("Web demosunda sistem günlüğü yoktur");
  // Demo ortamında uydurma olay satırı sunulmaz.
  await expect(panel.locator("[data-event-row]")).toHaveCount(0);
});
