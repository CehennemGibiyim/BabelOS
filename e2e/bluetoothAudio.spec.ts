import { expect, test } from "@playwright/test";

/* Bluetooth / Ses panelleri: web demosunda ana bilgisayar durumu yoktur —
   dürüst not gösterilir, uydurma aygıt/ses satırı sunulmaz. Ses sekmesi
   Başlat aramasından derin bağlantıyla da açılmalıdır. */

test("Bluetooth sekmesi web demosunda ana bilgisayar bölümünü dürüstçe gösterir", async ({ page }) => {
  await page.goto("./");
  await page.getByTitle("Denetim Masası").click();
  await page.locator(".cp-nav").getByRole("button", { name: "Bluetooth", exact: true }).click();

  const host = page.locator("[data-bt-host]");
  await expect(host).toBeVisible();
  await expect(host).toContainText("Web demosunda ana bilgisayar Bluetooth'u yoktur");
  await expect(page.locator("[data-bt-device]")).toHaveCount(0);
});

test("Ses sekmesi web demosunda dürüstçe kullanılamaz gösterir", async ({ page }) => {
  await page.goto("./");
  await page.getByTitle("Denetim Masası").click();
  await page.locator(".cp-nav").getByRole("button", { name: "Ses", exact: true }).click();

  const panel = page.locator("[data-sound-panel]");
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("Web demosunda ana bilgisayar sesi yoktur");
  await expect(panel.locator("[data-sound-row]")).toHaveCount(0);
});

test("Başlat araması Ses sekmesini bulur ve Denetim Masası'nda açar", async ({ page }) => {
  await page.goto("./");
  await page.locator("[data-start-button]").click();
  const menu = page.locator("[data-start-menu]");
  await expect(menu).toBeVisible();

  await menu.locator("input").fill("Ses");
  const settings = menu.locator('[data-search-group="settings"]');
  await expect(settings).toBeVisible();
  await settings.getByRole("button", { name: /Ses/ }).first().click();
  await expect(page.locator("[data-sound-panel]")).toBeVisible({ timeout: 15000 });
});
