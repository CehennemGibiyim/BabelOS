import { expect, test } from "@playwright/test";

test("dragging a window to the screen edge snaps it to half the desktop", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./");
  await page.locator('.dock-button[data-app="files"]').click();
  const win = page.locator(".os-window").filter({ has: page.locator(".window-titlebar") }).last();
  await expect(win).toBeVisible();
  const before = await win.boundingBox();
  if (!before) throw new Error("Files window has no layout box");
  const title = win.locator(".window-titlebar");
  const box = await title.boundingBox();
  if (!box) throw new Error("Window titlebar has no layout box");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(1438, 440, { steps: 12 });
  await page.mouse.up();
  const after = await win.boundingBox();
  if (!after) throw new Error("Snapped window has no layout box");
  expect(after.x).toBeGreaterThan(700);
  expect(after.width).toBeGreaterThan(650);
  expect(after.width).toBeLessThan(730);
  expect(after.y).toBeLessThan(before.y);
  expect(after.y).toBeCloseTo(56, 0);
});
