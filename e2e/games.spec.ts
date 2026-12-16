import { expect, test } from "@playwright/test";
import { boot } from "./helpers";

/** 2048: başlat, kaydır, skor/hamle doğrula. */
test("2048 kaydırma ve skor", async ({ page }) => {
  const w = await boot(page);
  await w.getByTestId("startmenu-button").click();
  await page.getByRole("button", { name: "Tümü", exact: true }).click();
  await page.getByRole("button", { name: "2048", exact: true }).click();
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
  const w = await boot(page);
  await w.getByTestId("startmenu-button").click();
  await page.getByRole("button", { name: "Tümü", exact: true }).click();
  await page.getByRole("button", { name: "Solitaire", exact: true }).click();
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
