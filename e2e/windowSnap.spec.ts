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

test("dragging to a corner snaps the window into a quadrant", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./");
  await page.locator('.dock-button[data-app="files"]').click();
  const win = page.locator(".os-window").last();
  const title = win.locator(".window-titlebar");
  const box = await title.boundingBox();
  if (!box) throw new Error("Window titlebar has no layout box");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(1, 1, { steps: 12 });
  await page.mouse.up();
  const snapped = await win.boundingBox();
  if (!snapped) throw new Error("Snapped window has no layout box");
  expect(snapped.x).toBeLessThan(20);
  expect(snapped.y).toBeCloseTo(56, 0);
  expect(snapped.width).toBeGreaterThan(650);
  expect(snapped.height).toBeGreaterThan(300);
  expect(snapped.height).toBeLessThan(450);
});

test("snapped group windows move together when one is dragged", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./");
  await page.locator('.dock-button[data-app="files"]').click();
  const firstWin = page.locator(".os-window").filter({ has: page.locator(".window-titlebar") }).last();
  await expect(firstWin).toBeVisible();
  const idA = await firstWin.getAttribute("data-window-id");
  if (!idA) throw new Error("Files window id missing");
  const winA = page.locator(`[data-window-id="${idA}"]`);
  // Focus the window itself so the Meta+Arrow shortcut is not typing-guarded.
  await winA.locator(".window-titlebar").click();
  await page.keyboard.press("Meta+ArrowLeft");
  await expect.poll(async () => {
    const b = await winA.boundingBox();
    return b ? b.x < 20 && Math.abs(b.width - 710) < 5 : false;
  }).toBeTruthy();
  await page.locator('.dock-button[data-app="writer"]').click();
  const secondWin = page.locator(".os-window").filter({ has: page.locator(".window-titlebar") }).last();
  await expect(secondWin).toBeVisible();
  const idB = await secondWin.getAttribute("data-window-id");
  if (!idB) throw new Error("Writer window id missing");
  const winB = page.locator(`[data-window-id="${idB}"]`);
  await winB.locator(".window-titlebar").click();
  await page.keyboard.press("Meta+ArrowRight");
  await expect.poll(async () => {
    const b = await winB.boundingBox();
    return b ? b.x > 700 && Math.abs(b.width - 710) < 5 : false;
  }).toBeTruthy();
  // Wait for entry animations to settle so titlebar boxes are stable.
  await expect.poll(async () => (await winA.boundingBox())?.x ?? -1).toBeLessThan(20);
  await expect.poll(async () => {
    const b = await winB.boundingBox();
    return b ? Math.abs(b.width - 710) < 5 : false;
  }).toBeTruthy();
  // Drag the group leftwards: B (right half) is already flush with the
  // right screen edge, and the window style clamps `left` to
  // 100% - width - 6, so a rightwards drag is visually absorbed even
  // though the store moves B correctly. Leftwards both can follow.
  const boxA = await winA.locator(".window-titlebar").boundingBox();
  const boxB0 = await winB.boundingBox();
  if (!boxA || !boxB0) throw new Error("window boxes missing");
  const startX = boxA.x + boxA.width / 2;
  const startY = boxA.y + boxA.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX - 80, startY + 40, { steps: 10 });
  await page.mouse.up();
  await expect.poll(async () => ((await winA.boundingBox())?.x ?? 0) < 0).toBeTruthy();
  // A starts at x=6 and the drag clamps at -20, so the group's effective
  // shift is -26 (not -80): B lands at 698, i.e. 26px left of its slot.
  await expect.poll(async () => ((await winB.boundingBox())?.x ?? 9999) < boxB0.x - 15).toBeTruthy();
  const boxB1 = await winB.boundingBox();
  if (!boxB1) throw new Error("B window has no layout box");
  expect(boxB1.y).toBeGreaterThan(boxB0.y + 10);
});

test("Meta+Arrow snaps the active window left and Meta+ArrowUp maximizes it", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./");
  await page.locator('.dock-button[data-app="files"]').click();
  const win = page.locator(".os-window").last();
  await expect(win).toBeVisible();
  await page.keyboard.press("Meta+ArrowLeft");
  await expect.poll(async () => (await win.boundingBox())?.width ?? 0).toBeGreaterThan(650);
  const snapped = await win.boundingBox();
  if (!snapped) throw new Error("Snapped window has no layout box");
  expect(snapped.x).toBeLessThan(20);
  expect(snapped.width).toBeLessThan(730);
  await page.keyboard.press("Meta+ArrowUp");
  await expect.poll(async () => (await win.boundingBox())?.width ?? 0).toBeGreaterThan(1300);
});
