import { expect, test } from "@playwright/test";

/* Gelişmiş snap düzenleri: büyüüt düğmesi üzerine gelince düzenler açılır
   menüsü (yarı / üçte bir / çeyrek); yarım yerleşimde Snap Assist boş
   alanı diğer pencereyle doldurmayı önerir. Başlık menüsünde de Sola/Sağa
   yasla kalemleri vardır. */

test("düzenler menüsü sağ yarıya yaslar, Snap Assist diğer pencereyi sola yerleştirir", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./");
  await page.locator('.dock-button[data-app="files"]').click();
  await page.locator('.dock-button[data-app="terminal"]').click();
  const filesWin = page.getByRole("dialog", { name: "Dosyalar" });
  const termWin = page.getByRole("dialog", { name: "Terminal" });
  await expect(termWin).toBeVisible({ timeout: 15000 });

  // Dosyalar'ı öne al ve büyüüt düğmesinin üzerine gel.
  await page.locator('.dock-button[data-app="files"]').click();
  await filesWin.locator(".window-buttons > div > button").hover();
  const layouts = page.locator("[data-snap-layouts]");
  await expect(layouts).toBeVisible();
  await layouts.getByRole("button", { name: "Sağa yasla", exact: true }).click();

  await expect.poll(async () => (await filesWin.boundingBox())?.x ?? 0).toBeGreaterThan(700);

  // Snap Assist: Terminal'i sol yarıya yerleştir.
  const assist = page.locator("[data-snap-assist]");
  await expect(assist).toBeVisible();
  await assist.getByRole("button", { name: "Terminal" }).click();

  await expect.poll(async () => (await termWin.boundingBox())?.x ?? 9999).toBeLessThan(60);
  const fb = await filesWin.boundingBox();
  const tb = await termWin.boundingBox();
  if (!fb || !tb) throw new Error("pencere kutuları yok");
  expect(fb.width).toBeGreaterThan(650);
  expect(fb.width).toBeLessThan(760);
  expect(tb.width).toBeGreaterThan(650);
  expect(tb.width).toBeLessThan(760);
  expect(tb.x + tb.width).toBeLessThanOrEqual(fb.x + 30);
});

test("başlık çubuğu sağ tık menüsü sola yaslar; başka pencere yoksa Assist çıkmaz", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./");
  await page.locator('.dock-button[data-app="files"]').click();
  const filesWin = page.getByRole("dialog", { name: "Dosyalar" });
  await expect(filesWin).toBeVisible({ timeout: 15000 });

  await filesWin.locator(".window-titlebar").click({ button: "right", position: { x: 110, y: 22 } });
  const menu = page.locator("[data-window-menu]");
  await expect(menu).toBeVisible();
  await menu.getByRole("menuitem", { name: "Sola yasla" }).click();

  await expect.poll(async () => (await filesWin.boundingBox())?.x ?? 9999).toBeLessThan(20);
  const box = await filesWin.boundingBox();
  if (!box) throw new Error("pencere kutusu yok");
  expect(box.width).toBeGreaterThan(650);
  expect(box.width).toBeLessThan(760);
  await expect(page.locator("[data-snap-assist]")).toHaveCount(0);
});

test("düzenler menüsü orta üçte bire yaslar", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./");
  await page.locator('.dock-button[data-app="files"]').click();
  const filesWin = page.getByRole("dialog", { name: "Dosyalar" });
  await expect(filesWin).toBeVisible({ timeout: 15000 });

  await filesWin.locator(".window-buttons > div > button").hover();
  const layouts = page.locator("[data-snap-layouts]");
  await expect(layouts).toBeVisible();
  await layouts.getByRole("button", { name: "Orta üçte bir", exact: true }).click();

  await expect.poll(async () => (await filesWin.boundingBox())?.x ?? 0).toBeGreaterThan(380);
  const box = await filesWin.boundingBox();
  if (!box) throw new Error("pencere kutusu yok");
  expect(box.x).toBeLessThan(580);
  expect(box.width).toBeGreaterThan(420);
  expect(box.width).toBeLessThan(540);
});
