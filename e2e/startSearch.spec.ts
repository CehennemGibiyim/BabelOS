import { expect, test } from "@playwright/test";

/* Başlat menüsü arama indeksi: uygulamalar + dosyalar + ayar sekmeleri.
   Dosya sonucu Dosyalar'ı doğru dizinde açar; ayar sonucu Denetim Masası'nı
   ilgili sekmede açar. */

test("Başlat araması dosyayı bulur ve doğru dizinde açar", async ({ page }) => {
  await page.goto("./");
  await page.locator("[data-start-button]").click();
  const menu = page.locator("[data-start-menu]");
  await expect(menu).toBeVisible();

  await menu.locator("input").fill("hosgeldin");
  const files = menu.locator('[data-search-group="files"]');
  await expect(files).toBeVisible();
  await expect(files).toContainText("hosgeldin.md");
  await expect(files).toContainText("/home/babel/Belgeler");

  await files.getByRole("button", { name: /hosgeldin/ }).click();
  await expect(page.locator(".os-window", { hasText: "hosgeldin.md" }).last()).toBeVisible({ timeout: 15000 });
  await expect(page.locator("[data-start-menu]")).toHaveCount(0);
});

test("Başlat araması ayar sekmesini bulur ve Denetim Masası'nda açar", async ({ page }) => {
  await page.goto("./");
  await page.locator("[data-start-button]").click();
  const menu = page.locator("[data-start-menu]");
  await expect(menu).toBeVisible();

  await menu.locator("input").fill("olay");
  const settings = menu.locator('[data-search-group="settings"]');
  await expect(settings).toBeVisible();
  await expect(settings).toContainText("Olay Görüntüleyici");

  await settings.getByRole("button", { name: /Olay Görüntüleyici/ }).click();
  await expect(page.locator("[data-events-panel]")).toBeVisible({ timeout: 15000 });
});
