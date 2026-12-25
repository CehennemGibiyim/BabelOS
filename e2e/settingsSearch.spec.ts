import { expect, test } from "@playwright/test";

test("Ayarlar araması: sonuç panele atlar ve vurgular", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="settings"]').click();
  const settings = page.getByRole("dialog", { name: "Ayarlar" }).first();
  await expect(settings.getByRole("heading", { name: "Windows Ayarları" })).toBeVisible();

  // Aksansız yazım da eşleşir: "vurgu" → "Vurgu rengi" paneli.
  await settings.getByRole("textbox", { name: "Bir ayar bulun" }).fill("vurgu");
  const result = settings.locator('[data-settings-result="accent"]');
  await expect(result).toContainText("Vurgu rengi");
  await result.click();

  // Görünüm sekmesine geçilir, vurgu paneli görünür ve hedef işaretlidir.
  await expect(settings.locator('[data-settings-target="accent"]')).toBeVisible();
  await expect(settings.getByText("Vurgu rengi", { exact: true })).toBeVisible();
  await expect(settings.getByRole("button", { name: "Geri" })).toBeVisible();
});

test("Ayarlar araması detay görünümünden açılır listeyle güncelleme alanına atlar", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="settings"]').click();
  const settings = page.getByRole("dialog", { name: "Ayarlar" }).first();
  await expect(settings.getByRole("heading", { name: "Windows Ayarları" })).toBeVisible();

  // Detay görünümüne gir, başlıktaki aramaya "ana bilgisayar" yaz.
  await settings.getByRole("button", { name: /Kişiselleştirme/ }).click();
  await settings.getByRole("textbox", { name: "Bir ayar bulun" }).fill("ana bilgisayar");

  const result = settings.locator('[data-settings-result="host-update"]');
  await expect(result).toBeVisible();
  await result.click();

  await expect(settings.locator('[data-settings-target="host-update"]')).toBeVisible();
  await expect(settings.locator("[data-host-update]")).toBeVisible();
});

test("Ayarlar araması sonuçsuz sorguda boş durumu gösterir", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="settings"]').click();
  const settings = page.getByRole("dialog", { name: "Ayarlar" }).first();
  await expect(settings.getByRole("heading", { name: "Windows Ayarları" })).toBeVisible();

  await settings.getByRole("textbox", { name: "Bir ayar bulun" }).fill("qqqq");
  await expect(settings.locator("[data-settings-results]")).toContainText("Sonuç bulunamadı");
});
