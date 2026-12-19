import { test, expect } from "@playwright/test";

// Canonical public-demo screenshot source. The image is converted to WebP and
// committed to docs/babelos-desktop.webp whenever the desktop presentation changes.
test("capture README desktop screenshot", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "single canonical screenshot renderer");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./");
  await expect(page.locator(".desktop-icons")).toBeVisible();
  await expect(page.locator(".brand-button")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(900);
  await page.screenshot({ path: "test-results/babelos-desktop.png", animations: "disabled" });
  await page.locator('.desktop-shortcut[data-app="settings"]').click();
  const settings = page.getByRole("dialog", { name: "Ayarlar" }).first();
  await expect(settings.getByRole("heading", { name: "Windows Ayarları" })).toBeVisible();
  await expect(settings.getByRole("button", { name: "Sistem", exact: true })).toBeVisible();
  await page.screenshot({ path: "test-results/babelos-settings.png", animations: "disabled" });
});
