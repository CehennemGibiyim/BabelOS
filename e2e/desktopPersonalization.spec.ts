import { expect, test } from "@playwright/test";

test("desktop icon sort and auto-arrange preferences survive reload", async ({ page }) => {
  await page.goto("./");
  await page.locator(".desktop").click({ button: "right", position: { x: 520, y: 420 } });
  const menu = page.locator(".context-popup");
  await menu.getByRole("button", { name: "Sıralama ölçütü" }).click();
  await menu.getByRole("menuitemcheckbox", { name: "Simgeleri otomatik düzenle" }).click();
  await expect(page.locator(".desktop-icons")).toHaveAttribute("data-auto-arrange", "off");
  await menu.getByRole("button", { name: "Ada göre" }).click();
  await expect(page.locator(".desktop-icons")).toHaveAttribute("data-sort", "name");
  // The context-menu dismiss layer remains above the desktop until explicitly closed.
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  const computer = page.locator('.desktop-shortcut[data-app="computer"]');
  const files = page.locator('.desktop-shortcut[data-app="files"]');
  await computer.dragTo(files);
  await expect.poll(() => page.locator(".desktop-shortcut").evaluateAll(nodes => nodes.slice(0, 2).map(node => node.getAttribute("data-app")))).toEqual(["files", "computer"]);

  await page.reload();
  await expect(page.locator(".desktop-icons")).toHaveAttribute("data-auto-arrange", "off");
  await expect(page.locator(".desktop-icons")).toHaveAttribute("data-sort", "name");
  await expect.poll(() => page.locator(".desktop-shortcut").evaluateAll(nodes => nodes.slice(0, 2).map(node => node.getAttribute("data-app")))).toEqual(["files", "computer"]);
});

test("duvar kağıdı slayt aralığı seçimi kalıcıdır", async ({ page }) => {
  await page.goto("./");
  await page.locator('.desktop-shortcut[data-app="control"]').click();
  const cp = page.getByRole("dialog", { name: "Denetim Masası" }).first();
  await expect(cp).toBeVisible();
  await cp.getByRole("button", { name: "Görünüm", exact: true }).click();
  const rotate = cp.locator("[data-wallpaper-rotate]");
  await expect(rotate).toBeVisible();
  await expect(rotate).toHaveValue("0");
  await rotate.selectOption("5");
  await expect(rotate).toHaveValue("5");

  await page.reload();
  await page.locator('.desktop-shortcut[data-app="control"]').click();
  const cp2 = page.getByRole("dialog", { name: "Denetim Masası" }).first();
  await expect(cp2).toBeVisible();
  await cp2.getByRole("button", { name: "Görünüm", exact: true }).click();
  await expect(cp2.locator("[data-wallpaper-rotate]")).toHaveValue("5");
});

test("eklenen masaüstü simgesi otomatik düzenleme kapalıyken varsayılanlarla karışık sıralanır", async ({ page }) => {
  // Uzun görünüm alanı: simge sütunu (8 simge) tamamen görünür kalsın.
  await page.setViewportSize({ width: 1280, height: 1100 });
  await page.goto("./");

  // 1) Çekirdek'ten Hava Durumu'nu masaüstüne sürükle (ek simge oluşur).
  await page.locator("[data-start-button]").click();
  const core = page.locator("[data-start-menu]");
  await core.getByRole("button", { name: "Tüm uygulamalar" }).click();
  await core.locator('[data-start-app="weather"]').dragTo(page.locator(".start-backdrop"), { targetPosition: { x: 32, y: 32 } });
  const weather = page.locator('.desktop-shortcut[data-app="weather"]');
  await expect(weather).toBeVisible();

  // 2) Otomatik düzenlemeyi kapat.
  await page.locator(".desktop").click({ button: "right", position: { x: 520, y: 420 } });
  const menu = page.locator(".context-popup");
  await menu.getByRole("button", { name: "Sıralama ölçütü" }).click();
  await menu.getByRole("menuitemcheckbox", { name: "Simgeleri otomatik düzenle" }).click();
  await expect(page.locator(".desktop-icons")).toHaveAttribute("data-auto-arrange", "off");
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();

  // 3) Ek simgeyi ilk simgenin üzerine sürükle: sıra karışık değişir.
  await weather.dragTo(page.locator('.desktop-shortcut[data-app="computer"]'));
  await expect.poll(() => page.locator(".desktop-shortcut").evaluateAll(nodes => nodes.slice(0, 2).map(n => n.getAttribute("data-app")))).toEqual(["weather", "computer"]);

  // 4) Kalıcılık: yenileme sonrası da aynı sıra.
  await page.reload();
  await expect(page.locator(".desktop-icons")).toHaveAttribute("data-auto-arrange", "off");
  await expect.poll(() => page.locator(".desktop-shortcut").evaluateAll(nodes => nodes.slice(0, 2).map(n => n.getAttribute("data-app")))).toEqual(["weather", "computer"]);
});
