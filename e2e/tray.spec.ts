import { expect, test } from "@playwright/test";

test("sistem tepsisi göstergeleri ve ayrıntı baloncuğu çalışır", async ({ page }) => {
  await page.goto("./");
  const tray = page.locator("[data-tray]");
  await expect(tray).toBeVisible();
  await expect(tray).toContainText(/\d{2}:\d{2}/);
  await expect(tray.locator("[data-babeld-tray]")).toHaveAttribute("data-state", "web");

  await page.locator("[data-tray-toggle]").click();
  const popover = page.locator("[data-tray-popover]");
  await expect(popover).toBeVisible();
  await expect(popover).toContainText("web demosunda yok");
  await expect(popover).toContainText("Ağ");

  await page.locator("[data-tray-toggle]").click();
  await expect(popover).toHaveCount(0);
});

test("tepsi saat göstergesi sağ tık menüsü tarih/saat ayarlarını açar", async ({ page }) => {
  await page.goto("./");
  await page.locator('[data-tray-indicator="clock"]').click({ button: "right" });
  const menu = page.locator('[data-tray-menu="clock"]');
  await expect(menu).toBeVisible();
  await menu.getByRole("menuitem", { name: "Tarih ve saat ayarları" }).click();
  await expect(page.locator(".os-window").filter({ hasText: "Denetim Masası" }).last()).toBeVisible({ timeout: 15000 });
  await expect(menu).toHaveCount(0);
});

test("tepsi babeld göstergesi sağ tık menüsü durumu ve yeniden yoklamayı sunar", async ({ page }) => {
  await page.goto("./");
  await page.locator('[data-tray-indicator="babeld"]').click({ button: "right" });
  const menu = page.locator('[data-tray-menu="babeld"]');
  await expect(menu).toBeVisible();
  await expect(menu).toContainText("babeld");
  await menu.getByRole("menuitem", { name: "Sağlığı yeniden yokla" }).click();
  await expect(menu).toHaveCount(0);
});

test("tepsi ağ göstergesi sağ tık menüsü ağ ayarlarını açar", async ({ page }) => {
  await page.goto("./");
  await page.locator('[data-tray-indicator="network"]').click({ button: "right" });
  const menu = page.locator('[data-tray-menu="network"]');
  await expect(menu).toBeVisible();
  await menu.getByRole("menuitem", { name: "Ağ ayarları" }).click();
  await expect(page.locator(".os-window").filter({ hasText: "Denetim Masası" }).last()).toBeVisible({ timeout: 15000 });
});

test("tepsi pil göstergesi (Battery API varsa) sağ tık menüsü açar", async ({ page }) => {
  await page.goto("./");
  // Pil göstergesi yalnız Battery API olan tarayıcıda render edilir.
  if (await page.locator('[data-testid="battery-indicator"]').count()) {
    await page.locator('[data-tray-indicator="battery"]').click({ button: "right" });
    const menu = page.locator('[data-tray-menu="battery"]');
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "Güç ayarları" })).toBeVisible();
  }
});
