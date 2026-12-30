import { expect, test } from "@playwright/test";

/* Terminal sağ tık bağlam menüsü: Tümünü seç → Kopyala → Yapıştır
   komut satırına metni getirir; Temizle ekranı boşaltır. */

test("Terminal bağlam menüsü seç-kopyala-yapıştır-temizle akışı", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="terminal"]').click();
  const win = page.locator('[data-window-id^="terminal-"]').first();
  await expect(win).toBeVisible();
  await expect(win.locator("pre").filter({ hasText: "babel-shell" })).toHaveCount(1);

  const menu = win.locator("[data-term-context-menu]");
  const firstLine = win.locator("pre").first();

  // Sağ tık menüyü açar; seçim yokken Kopyala pasiftir.
  await firstLine.click({ button: "right" });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Kopyala" })).toBeDisabled();

  // Tümünü seç → sağ tık → Kopyala.
  await menu.getByRole("menuitem", { name: "Tümünü seç" }).click();
  await expect(menu).toBeHidden();
  await firstLine.click({ button: "right" });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Kopyala" })).toBeEnabled();
  await menu.getByRole("menuitem", { name: "Kopyala" }).click();
  await expect(menu).toBeHidden();

  // Sağ tık → Yapıştır: komut girdisi kopyalanan çıktıyı alır.
  await firstLine.click({ button: "right" });
  await menu.getByRole("menuitem", { name: "Yapıştır" }).click();
  const input = win.getByRole("textbox", { name: "Terminal komutu" });
  await expect(input).toHaveValue(/babel-shell/);

  // Temizle ekranı boşaltır (girdi değeri metin değildir).
  await firstLine.click({ button: "right" });
  await menu.getByRole("menuitem", { name: "Temizle" }).click();
  await expect(win.locator("pre").filter({ hasText: "babel-shell" })).toHaveCount(0);
});
