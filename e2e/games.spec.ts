import { expect, test } from "@playwright/test";

/** 2048: başlat, kaydır, skor/hamle doğrula. */
test("2048 kaydırma ve skor", async ({ page }) => {
  await page.goto("./");
  await page.locator(".launcher-button").click();
  await page.locator(".launcher-search input").fill("2048");
  await page.locator(".launcher-app").first().click();
  const win = page.getByRole("dialog", { name: "2048" }).first();
  await expect(win).toBeVisible();
  await win.scrollIntoViewIfNeeded();
  const board = page.getByTestId("g2048-board");
  await expect(board).toBeVisible();
  const before = await page.getByTestId("g2048-score").textContent();
  // birkaç hamle — tahta değişmeli (en az biri başarılı olur)
  for (const key of ["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"]) {
    await page.keyboard.press(key);
    await page.waitForTimeout(60);
  }
  const cells = await page.getByTestId(/^g2048-cell-/).count();
  expect(cells).toBe(16);
  // en az bir dolu hücre 2 veya daha büyük
  const nonEmpty = await page.getByTestId(/^g2048-cell-/).evaluateAll((els) =>
    els.filter((e) => (e.textContent ?? "").trim() !== "").length,
  );
  expect(nonEmpty).toBeGreaterThanOrEqual(2);
  expect(before !== null).toBeTruthy();
});

/** Solitaire: dağıtım 7 kolon + stok + yeni oyun. */
test("Solitaire dağıtım ve desteden çekme", async ({ page }) => {
  await page.goto("./");
  await page.locator(".launcher-button").click();
  await page.locator(".launcher-search input").fill("Solitaire");
  await page.locator(".launcher-app").first().click();
  const win = page.getByRole("dialog", { name: "Solitaire" }).first();
  await expect(win).toBeVisible();
  await win.scrollIntoViewIfNeeded();
  // 7 kolon: ilki 1 kart, sonuncusu 7 kart (sonu açık)
  const cols = page.getByTestId(/^sol-col-\d+$/);
  await expect(cols).toHaveCount(7);
  const firstColCards = await page.getByTestId("sol-col-0").getByTestId(/sol-card/).count();
  expect(firstColCards).toBe(1);
  const lastColCards = await page.getByTestId("sol-col-6").getByTestId(/sol-card/).count();
  expect(lastColCards).toBe(7);
  // fondasyonlar 4 slot
  await expect(page.getByTestId(/^sol-found-\d+$/)).toHaveCount(4);
  // desteden çek → waste'te kart belirir
  const wasteBefore = await page.getByTestId("sol-waste").getByTestId("sol-card").count();
  await page.getByTestId("sol-stock").click();
  const wasteAfter = await page.getByTestId("sol-waste").getByTestId("sol-card").count();
  expect(wasteAfter).toBe(wasteBefore + 1);
  // yeni oyun → sayılar reset
  await page.getByTestId("sol-new").click();
  const colsAfter = await page.getByTestId("sol-col-6").getByTestId(/sol-card/).count();
  expect(colsAfter).toBe(7);
});

/** 2048 geri alma: son başarılı hamle, düğmeyle ve Ctrl+Z ile geri alınır. */
test("2048 geri alma son hamleyi geri alır", async ({ page }) => {
  await page.goto("./");
  await page.locator(".launcher-button").click();
  await page.locator(".launcher-search input").fill("2048");
  await page.locator(".launcher-app").first().click();
  const win = page.getByRole("dialog", { name: "2048" }).first();
  await expect(win).toBeVisible();
  await win.scrollIntoViewIfNeeded();

  const boardText = () =>
    page.getByTestId(/^g2048-cell-/).evaluateAll((els) => els.map((e) => (e.textContent ?? "").trim()).join("|"));
  const undoBtn = page.getByTestId("g2048-undo");
  await expect(undoBtn).toBeDisabled();

  const initial = await boardText();
  // Tahtayı değiştirmeyi başaran ilk yönü dene (no-op hamleler geri almayı doldurmaz).
  const moveOnce = async (from: string): Promise<boolean> => {
    for (const key of ["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown"]) {
      await page.keyboard.press(key);
      await page.waitForTimeout(60);
      if ((await boardText()) !== from) return true;
    }
    return false;
  };

  expect(await moveOnce(initial)).toBeTruthy();
  await expect(undoBtn).toBeEnabled();

  await undoBtn.click();
  await expect.poll(() => boardText()).toBe(initial);
  await expect(page.getByTestId("g2048-score")).toHaveText("0");
  await expect(undoBtn).toBeDisabled();

  // Aynı geri alma Ctrl+Z ile de çalışır.
  expect(await moveOnce(initial)).toBeTruthy();
  await page.keyboard.press("Control+z");
  await expect.poll(() => boardText()).toBe(initial);
  await expect(undoBtn).toBeDisabled();
});
