import { expect, test } from "@playwright/test";

/* Başlat düğmesi ve Başlat menüsü (İş 39): dock'taki logo düğmesi menüyü
   açar — arama, sabit uygulamalar, tüm uygulamalar, kullanıcı ve güç. */

test("Başlat menüsü: arama → uygulama açılır, güç menüsü görünür", async ({ page }) => {
  await page.goto("./");
  await page.locator("[data-start-button]").click();
  const menu = page.locator("[data-start-menu]");
  await expect(menu).toBeVisible();

  // Sabit uygulamalar ızgarada görünür (pinned: assistant, files, terminal…).
  // Not: alt satırda da bir "Dosyalar" kısayolu var — ızgaraya kısıtla.
  await expect(menu.locator(".start-grid").getByRole("button", { name: "Dosyalar" })).toBeVisible();

  // Arama → Enter ilk sonucu açar (Terminal).
  const search = menu.locator("input");
  await search.fill("Term");
  await search.press("Enter");
  await expect(page.locator(".os-window").filter({ hasText: "Terminal" }).last()).toBeVisible({ timeout: 15000 });

  // Menü kapandı (uygulama açılınca).
  await expect(page.locator("[data-start-menu]")).toHaveCount(0);

  // Yeniden aç → güç menüsü kalemi görünür (tıklamadan bırak).
  await page.locator("[data-start-button]").click();
  await expect(menu).toBeVisible();
  await page.locator("[data-start-power]").click();
  await expect(menu.getByTestId("start-sleep")).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Kapat" })).toBeVisible();

  // Esc menüyü kapatır.
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-start-menu]")).toHaveCount(0);
});

test("Başlat menüsü: dışarı tıklama kapatır, tüm uygulamalar Launcher'ı açar", async ({ page }) => {
  await page.goto("./");
  await page.locator("[data-start-button]").click();
  const menu = page.locator("[data-start-menu]");
  await expect(menu).toBeVisible();

  await menu.getByRole("button", { name: /Uygulamalar/ }).click();
  await expect(page.locator("[data-start-menu]")).toHaveCount(0);
  await expect(page.locator(".app-launcher")).toBeVisible();

  // Esc Launcher'ı kapatır (desktop Escape katmanı), masaüstü geri gelir.
  await page.keyboard.press("Escape");
  await expect(page.locator(".app-launcher")).toHaveCount(0);

  // Başlat menüsü yeniden açılabilir.
  await page.locator("[data-start-button]").click();
  await expect(page.locator("[data-start-menu]")).toBeVisible();
});
