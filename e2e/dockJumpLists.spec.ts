import { expect, test } from "@playwright/test";

/* Dock atlama listeleri: simgeye sağ tık → "Hızlı görevler" bölümünden
   hedef uygulama props ile (yeni pencere olarak) açılır. */

test("Dosyalar simgesi sağ tık menüsünden Belgeler'e atlanır", async ({ page }) => {
  await page.goto("./");

  // Sağ tık menüsü: Hızlı görevler + standart yerler görünür.
  await page.locator('.dock-button[data-app="files"]').click({ button: "right" });
  const menu = page.locator("[data-dock-menu]");
  await expect(menu).toBeVisible();
  await expect(menu).toContainText("Hızlı görevler");
  await expect(menu.locator('[data-jump-item="files:docs"]')).toBeVisible();
  await expect(menu.locator('[data-jump-item="files:projects"]')).toBeVisible();

  // Belgeler ögesi: Dosyalar penceresi Belgeler klasöründe açılır.
  await menu.locator('[data-jump-item="files:docs"]').click();
  const files = page.getByRole("dialog", { name: "Dosyalar" });
  await expect(files).toBeVisible();
  await expect(files.locator(".file-list-heading")).toHaveAttribute("aria-label", "Klasör: /home/babel/Belgeler");
});

test("Terminal atlama listesi ikinci terminal penceresi açar", async ({ page }) => {
  await page.goto("./");

  await page.locator('.dock-button[data-app="terminal"]').click();
  await expect(page.locator('[data-window-id^="terminal-"]')).toHaveCount(1);

  // Sağ tık → Yeni terminal penceresi → ikinci pencere.
  await page.locator('.dock-button[data-app="terminal"]').click({ button: "right" });
  const menu = page.locator("[data-dock-menu]");
  await expect(menu.locator('[data-jump-item="terminal:new"]')).toBeVisible();
  await menu.locator('[data-jump-item="terminal:new"]').click();
  await expect(page.locator('[data-window-id^="terminal-"]')).toHaveCount(2);
});

test("Görev Yöneticisi atlama listesi başlangıç paneline açar", async ({ page }) => {
  await page.goto("./");

  await page.locator('.dock-button[data-app="monitor"]').click({ button: "right" });
  const menu = page.locator("[data-dock-menu]");
  await expect(menu.locator('[data-jump-item="monitor:startup"]')).toBeVisible();
  await menu.locator('[data-jump-item="monitor:startup"]').click();

  const monitor = page.getByRole("dialog", { name: "Görev Yöneticisi" });
  await expect(monitor).toBeVisible();
  await expect(monitor.locator("[data-startup]")).toBeVisible();
});
