import { expect, test } from "@playwright/test";

/* Sistem geneli sağ tık bağlam menüleri: masaüstü arka planı (Yeni dosya,
   Yapıştır), masaüstü kısayolu (Aç), dock simgesi (Aç / Pencereyi kapat)
   ve pencere başlık çubuğu sistem menüsü (Küçült / Büyüt / Kapat). */

test("masaüstü sağ tık: Yeni dosya oluşturur, Yapıştır pano içeriğini yapıştırır", async ({ page }) => {
  await page.goto("./");

  // Boş masaüstüne sağ tık → Yeni dosya formu.
  await page.locator(".desktop").click({ button: "right", position: { x: 520, y: 420 } });
  const menu = page.locator(".context-popup");
  await expect(menu).toBeVisible();
  await menu.getByRole("button", { name: "Yeni dosya" }).click();
  await menu.locator('input[name="name"]').fill("baglam.txt");
  await menu.getByRole("button", { name: "Yeni dosya" }).click();

  // Dosyalar /home/babel'de açılır ve dosya görünür.
  const filesWin = page.locator(".os-window", { hasText: "baglam.txt" });
  await expect(filesWin.last()).toBeVisible({ timeout: 15000 });

  // Dosyayı kopyala.
  const row = page.locator("[data-file-row='baglam.txt']");
  await row.click({ button: "right" });
  const fileMenu = page.getByRole("menu", { name: "Dosya menüsü" });
  await expect(fileMenu).toBeVisible();
  await fileMenu.getByRole("menuitem", { name: "Kopyala", exact: true }).click();

  // Dosyalar penceresini kapat, masaüstüne sağ tık → Yapıştır.
  await filesWin.locator(".window-titlebar button").last().click();
  await expect(page.locator(".os-window", { hasText: "baglam.txt" })).toHaveCount(0);
  await page.locator(".desktop").click({ button: "right", position: { x: 520, y: 420 } });
  await expect(menu).toBeVisible();
  await menu.getByRole("button", { name: "Yapıştır" }).click();

  // Yapıştırılan kopya /home/babel'de.
  await page.locator('.dock-button[data-app="files"]').click();
  await expect(page.locator("[data-file-row='baglam - kopya.txt']")).toBeVisible({ timeout: 15000 });
});

test("masaüstü kısayolu sağ tık: Aç uygulamayı başlatır", async ({ page }) => {
  await page.goto("./");
  const shortcut = page.locator('.desktop-shortcut[data-app="terminal"]');
  await shortcut.click({ button: "right" });
  const menu = page.locator(".context-popup");
  await expect(menu).toBeVisible();
  await menu.getByRole("button", { name: "Aç", exact: true }).click();
  await expect(page.locator(".os-window", { hasText: "Terminal" }).last()).toBeVisible({ timeout: 15000 });
});

test("dock simgesi sağ tık: Aç ve Pencereyi kapat", async ({ page }) => {
  await page.goto("./");
  const dockFiles = page.locator('.dock-button[data-app="files"]');

  await dockFiles.click({ button: "right" });
  const dockMenu = page.locator("[data-dock-menu]");
  await expect(dockMenu).toBeVisible();
  // Çalışmıyorken kapat öğesi yok.
  await expect(dockMenu.getByRole("menuitem", { name: "Pencereyi kapat" })).toHaveCount(0);
  await dockMenu.getByRole("menuitem", { name: "Aç", exact: true }).click();
  await expect(page.locator(".os-window", { hasText: "Dosyalar" }).last()).toBeVisible({ timeout: 15000 });

  // Şimdi çalışıyor: Pencereyi kapat görünür ve pencereyi kapatır.
  await dockFiles.click({ button: "right" });
  await expect(dockMenu).toBeVisible();
  await dockMenu.getByRole("menuitem", { name: "Pencereyi kapat" }).click();
  await expect(page.locator(".os-window", { hasText: "Dosyalar" })).toHaveCount(0);
});

test("pencere başlık çubuğu sağ tık: sistem menüsü büyütür ve kapatır", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="files"]').click();
  const filesWin = page.locator(".os-window", { hasText: "Dosyalar" }).last();
  await expect(filesWin).toBeVisible({ timeout: 15000 });

  const titlebar = filesWin.locator(".window-titlebar");
  await titlebar.click({ button: "right", position: { x: 110, y: 22 } });
  const winMenu = page.locator("[data-window-menu]");
  await expect(winMenu).toBeVisible();
  await expect(winMenu.getByRole("menuitem", { name: "Küçült" })).toBeVisible();
  await winMenu.getByRole("menuitem", { name: "Büyüt" }).click();

  // Büyütülünce menü Geri yükle sunar.
  await titlebar.click({ button: "right", position: { x: 110, y: 22 } });
  await expect(winMenu).toBeVisible();
  await expect(winMenu.getByRole("menuitem", { name: "Geri yükle" })).toBeVisible();
  await winMenu.getByRole("menuitem", { name: "Kapat" }).click();
  await expect(page.locator(".os-window", { hasText: "Dosyalar" })).toHaveCount(0);
});

test("Babel barına sabitleme: Çekirdek ve dock sağ tıkından, kalıcı", async ({ page }) => {
  await page.goto("./");
  const dockWeather = page.locator('.dock-button[data-app="weather"]');
  await expect(dockWeather).toHaveCount(0);

  // Çekirdek panelinden sağ tıkla bar'a sabitle (Hava Durumu varsayılan sabitlerde yok).
  await page.locator("[data-start-button]").click();
  const core = page.locator("[data-start-menu]");
  await core.getByRole("button", { name: "Tüm uygulamalar" }).click();
  await core.locator('[data-start-app="weather"]').click({ button: "right" });
  await expect(core.locator("[data-dock-pin-toggle]")).toContainText("Babel barına sabitle");
  await core.locator("[data-dock-pin-toggle]").click();
  await page.keyboard.press("Escape");
  await expect(dockWeather).toBeVisible();

  // Bar düğmesiyle aç; çalışırken sabitlemeyi kaldır — simge çalışıyor diye kalır.
  await dockWeather.click();
  await expect(page.locator(".os-window", { hasText: "Hava Durumu" }).last()).toBeVisible({ timeout: 15000 });
  await dockWeather.click({ button: "right" });
  const dockMenu = page.locator("[data-dock-menu]");
  await expect(dockMenu.locator("[data-dock-pin-toggle]")).toContainText("Babel barından kaldır");
  await dockMenu.locator("[data-dock-pin-toggle]").click();
  await expect(dockWeather).toBeVisible();

  // Pencereyi dock menüsünden kapatınca simge bar'dan düşer.
  await dockWeather.click({ button: "right" });
  await dockMenu.getByRole("menuitem", { name: "Pencereyi kapat" }).click();
  await expect(page.locator(".os-window", { hasText: "Hava Durumu" })).toHaveCount(0);
  await expect(dockWeather).toHaveCount(0);
});

test("Babel barı: simgeler sürüklenerek sıralanır ve sıra kalıcıdır", async ({ page }) => {
  await page.goto("./");
  const browser = page.locator('.dock-button[data-app="browser"]');
  const assistant = page.locator('.dock-button[data-app="assistant"]');
  const before = (await browser.boundingBox())!.x;
  const assistantBefore = (await assistant.boundingBox())!.x;
  expect(before).toBeGreaterThan(assistantBefore);

  // Tarayıcı simgesini Asistan'ın üzerine sürükle: önüne geçer.
  await browser.dragTo(assistant);
  await expect.poll(async () => Math.round((await browser.boundingBox())!.x)).toBeLessThan(Math.round((await assistant.boundingBox())!.x));

  // Sıra kalıcı: sayfa yenilenince de Tarayıcı, Asistan'dan soldadır.
  await page.reload();
  const browser2 = page.locator('.dock-button[data-app="browser"]');
  const assistant2 = page.locator('.dock-button[data-app="assistant"]');
  await expect(browser2).toBeVisible();
  await expect.poll(async () => Math.round((await browser2.boundingBox())!.x)).toBeLessThan(Math.round((await assistant2.boundingBox())!.x));
});
