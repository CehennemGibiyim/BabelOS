import { expect, test } from "@playwright/test";

/** Rubber-band ile masaüstü simgelerini toplu seçme (boş alan sürüklemesi). */
test("rubber-band dragging over empty desktop selects covering icons", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("./");
  const computer = page.locator('.desktop-shortcut[data-app="computer"]');
  await expect(computer).toBeVisible();
  const box = await computer.boundingBox();
  if (!box) throw new Error("computer icon has no box");
  // Drag from the empty area right of the icon column across the first icon
  // (start stays below the top bar so the drag begins on the desktop).
  await page.mouse.move(box.x + box.width + 120, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + 10, box.y + box.height + 30, { steps: 8 });
  await page.mouse.up();
  await expect(computer).toHaveAttribute("data-selected", "true");
  // A plain click on empty desktop clears the selection again.
  await page.mouse.click(box.x + box.width + 220, box.y + 200);
  await expect(computer).not.toHaveAttribute("data-selected", "true");
});

test("Ctrl+click toggles icon selection without opening the app", async ({ page }) => {
  await page.goto("./");
  const files = page.locator('.desktop-shortcut[data-app="files"]');
  await expect(files).toBeVisible();
  await files.click({ modifiers: ["Control"] });
  await expect(files).toHaveAttribute("data-selected", "true");
  await expect(page.locator(".os-window[data-app-id=\"files\"]")).toHaveCount(0);
  await files.click({ modifiers: ["Control"] });
  await expect(files).not.toHaveAttribute("data-selected", "true");
});

test("ok tuşları simgeler arasında odağı taşır, Enter uygulamayı açar", async ({ page }) => {
  await page.goto("./");
  const computer = page.locator('.desktop-shortcut[data-app="computer"]');
  await expect(computer).toBeVisible();
  await computer.focus();
  const focusedApp = () => page.evaluate(() => document.activeElement?.getAttribute("data-app"));
  await page.keyboard.press("ArrowDown");
  await expect.poll(focusedApp).toBe("files");
  await page.keyboard.press("ArrowUp");
  await expect.poll(focusedApp).toBe("computer");
  await page.keyboard.press("End");
  await expect.poll(focusedApp).not.toBe("computer");
  await page.keyboard.press("Home");
  await expect.poll(focusedApp).toBe("computer");
  await page.keyboard.press("ArrowDown");
  await expect.poll(focusedApp).toBe("files");
  await page.keyboard.press("Enter");
  await expect(page.locator('.os-window[data-app-id="files"]')).toBeVisible();
});

test("selected extra icons can be removed in bulk from the context menu", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1100 });
  await page.goto("./");
  // Masaüstüne iki ek simge bırak (Hava Durumu + Solitaire).
  for (const appId of ["weather", "solitaire"]) {
    await page.locator("[data-start-button]").click();
    const core = page.locator("[data-start-menu]");
    await core.getByRole("button", { name: "Tüm uygulamalar" }).click();
    await core.locator(`[data-start-app="${appId}"]`).dragTo(page.locator(".start-backdrop"), { targetPosition: { x: 32, y: 32 } });
    await expect(page.locator(`.desktop-shortcut[data-app="${appId}"]`)).toBeVisible();
    await page.keyboard.press("Escape");
  }
  const weather = page.locator('.desktop-shortcut[data-app="weather"]');
  const solitaire = page.locator('.desktop-shortcut[data-app="solitaire"]');
  // İkisini de seç (Ctrl+tık).
  await weather.click({ modifiers: ["Control"] });
  await solitaire.click({ modifiers: ["Control"] });
  await expect(weather).toHaveAttribute("data-selected", "true");
  await expect(solitaire).toHaveAttribute("data-selected", "true");
  // Sağ tık → toplu kaldırma öğesi.
  await weather.click({ button: "right" });
  const bulk = page.locator("[data-remove-many]");
  await expect(bulk).toBeVisible();
  await bulk.click();
  await expect(weather).toBeHidden();
  await expect(solitaire).toBeHidden();
});
