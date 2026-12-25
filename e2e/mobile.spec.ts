import { test, expect, type Page } from "@playwright/test";

async function windowFitsViewport(page: Page) {
  const win = page.locator(".os-window").last();
  await expect(win).toBeVisible();
  const rect = await win.boundingBox();
  const viewport = page.viewportSize()!;
  expect(rect).not.toBeNull();
  expect(rect!.x).toBeGreaterThanOrEqual(0);
  expect(rect!.y).toBeGreaterThanOrEqual(0);
  expect(rect!.x + rect!.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(rect!.y + rect!.height).toBeLessThanOrEqual(viewport.height + 1);
  return win;
}

test("phone launcher opens editor; touch controls minimize, restore and close", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  await page.locator(".launcher-button").tap();
  await page.getByRole("button", { name: "Kod Stüdyosu" }).tap();
  const win = await windowFitsViewport(page);
  const close = win.getByRole("button", { name: "Kapat" });
  const bounds = await close.boundingBox();
  // Alt-piksel yerleşim gürültüsüne tolerans (44px tasarım hedefi).
  expect(Math.round(bounds!.width)).toBeGreaterThanOrEqual(44);
  expect(Math.round(bounds!.height)).toBeGreaterThanOrEqual(44);
  const editor = page.getByRole("textbox", { name: "Kod düzenleyici" });
  await editor.fill("console.log('mobil test')");
  await page.getByRole("button", { name: /Çalıştır/ }).tap();
  await expect(page.getByText("mobil test", { exact: false })).toBeVisible();
  await win.getByRole("button", { name: "Küçült" }).tap();
  await expect(win).toHaveAttribute("inert", "");
  await page.locator('.dock-button[data-app="code"]').tap();
  await expect(win).not.toHaveAttribute("inert", "");
  await close.tap();
  await expect(win).toHaveCount(0);
});

test("terminal window fits after landscape resize", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="terminal"]').tap();
  await windowFitsViewport(page);
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: size.height, height: size.width });
  const win = await windowFitsViewport(page);
  await expect(win.getByRole("textbox", { name: "Terminal komutu" })).toBeVisible();
  await win.getByRole("button", { name: "Kapat" }).tap();
  await expect(win).toHaveCount(0);
});

test("shell guards touch scrolling and mobile input zoom", async ({ page }) => {
  await page.goto("./");
  // Sayfa dışı kaydırma zinciri / pull-to-refresh kapalı (overscroll kalıtımlı).
  const body = page.locator("body");
  expect(await body.evaluate((el) => getComputedStyle(el).overscrollBehavior)).toBe("none");
  // Çift dokunma sayfa yakınlaştırması kapalı; kaydırma/pinch korunur.
  expect(await page.locator(".desktop").evaluate((el) => getComputedStyle(el).touchAction)).toBe("manipulation");
  // Dokunmatik cihazda odaklanan girdiler iOS otomatik yakınlaştırmasını tetiklemesin.
  await page.locator('.dock-button[data-app="terminal"]').tap();
  const input = page.getByRole("textbox", { name: "Terminal komutu" });
  await expect(input).toBeVisible();
  const fontSize = parseFloat(await input.evaluate((el) => getComputedStyle(el).fontSize));
  expect(fontSize).toBeGreaterThanOrEqual(16);
});
