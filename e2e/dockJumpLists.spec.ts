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

test("son gezilen klasör Dosyalar atlama listesinde recent olarak görünür", async ({ page }) => {
  await page.goto("./");

  // Dosyalar'da /apps klasörüne git (son kullanılanlara işlenir).
  await page.locator('.dock-button[data-app="files"]').click();
  const files = page.getByRole("dialog", { name: "Dosyalar" });
  await page.keyboard.press("Control+l");
  const address = files.getByRole("textbox", { name: "Konum yolu" });
  await address.fill("/apps");
  await address.press("Enter");
  await expect(files.locator(".file-list-heading")).toHaveAttribute("aria-label", "Klasör: /apps");

  // Sağ tık menüsü: Son kullanılanlar bölümünde /apps ögesi belirir.
  await page.locator('.dock-button[data-app="files"]').click({ button: "right" });
  const menu = page.locator("[data-dock-menu]");
  await expect(menu).toContainText("Son kullanılanlar");
  const recent = menu.locator('[data-jump-item="files:recent:/apps"]');
  await expect(recent).toBeVisible();
  await expect(recent).toContainText("apps");

  // Ögeye tıklamak /apps'te ikinci bir Dosyalar penceresi açar.
  await recent.click();
  await expect(page.locator('[data-window-id^="files-"]')).toHaveCount(2);
});

test("Kod Stüdyosu'nda açılan dosya atlama listesine recent olarak işlenir", async ({ page }) => {
  await page.goto("./");

  // Dosyalar → Belgeler → hosgeldin.md çift tık: Kod Stüdyosu dosyada açılır.
  await page.locator('.dock-button[data-app="files"]').click();
  const files = page.getByRole("dialog", { name: "Dosyalar" });
  await files.getByRole("button", { name: "Belgeler", exact: true }).click();
  await files.locator('[data-file-row="hosgeldin.md"]').dblclick();
  const code = page.getByRole("dialog", { name: "Kod Stüdyosu" });
  await expect(code).toBeVisible();

  // Kod simgesi sağ tık menüsü: dosya son kullanılanlarda görünür.
  await page.locator('.dock-button[data-app="code"]').click({ button: "right" });
  const menu = page.locator("[data-dock-menu]");
  const recent = menu.locator('[data-jump-item="code:recent:/home/babel/Belgeler/hosgeldin.md"]');
  await expect(recent).toBeVisible();
  await expect(recent).toContainText("hosgeldin.md");

  // Ögeye tıklamak dosyayı ikinci Kod penceresinde açar.
  await recent.click();
  await expect(page.locator('[data-window-id^="code-"]')).toHaveCount(2);
});
