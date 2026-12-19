import { expect, test } from "@playwright/test";

test("Windows-style Settings home navigates existing BabelOS settings and back", async ({ page }) => {
  await page.goto("./");
  await page.locator('.desktop-shortcut[data-app="settings"]').click();
  const settings = page.getByRole("dialog", { name: "Ayarlar" }).first();
  await expect(settings.getByRole("heading", { name: "Windows Ayarları" })).toBeVisible();
  await expect(settings.locator(".win-settings-category")).toHaveCount(13);

  await settings.getByRole("button", { name: "Kişiselleştirme", exact: true }).click();
  await expect(settings.getByRole("button", { name: "Geri", exact: false })).toBeVisible();
  await expect(settings.getByText("Tema", { exact: true })).toBeVisible();
  await settings.getByRole("button", { name: "Geri" }).click();
  await expect(settings.getByRole("heading", { name: "Windows Ayarları" })).toBeVisible();

  const search = settings.getByRole("textbox", { name: "Bir ayar bulun" });
  await search.fill("güncelleştirme");
  await expect(settings.locator(".win-settings-category")).toHaveCount(1);
  await expect(settings.getByRole("button", { name: "Güncelleştirme ve Güvenlik", exact: true })).toBeVisible();
});
