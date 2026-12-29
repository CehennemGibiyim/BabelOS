import { expect, test } from "@playwright/test";

/* Saat baloncuğu takvimi: saate tıklamak ay ızgarasını açar; bugün
   vurgulanır, önceki/sonraki ay ve gün seçimi çalışır. */

test("saate tıklamak ay takvimini açar; bugün vurgulanır, aylar gezilir", async ({ page }) => {
  await page.goto("./");
  await page.locator("[data-clock-button]").click();

  const cal = page.locator("[data-calendar]");
  await expect(cal).toBeVisible();
  await expect(cal.locator("[data-today]")).toHaveCount(1);

  const title = cal.locator("[data-calendar-title]");
  const firstTitle = (await title.textContent()) ?? "";
  expect(firstTitle).toContain(String(new Date().getFullYear()));

  // Sonraki ay: başlık değişir, ızgara o ayın günlerini taşır.
  await cal.getByRole("button", { name: "Sonraki ay" }).click();
  await expect(title).not.toHaveText(firstTitle);
  await expect(cal.locator('[data-day$="-01"]')).toHaveCount(1);

  // Önceki ay: ilk görünüme döner.
  await cal.getByRole("button", { name: "Önceki ay" }).click();
  await expect(title).toHaveText(firstTitle);

  // Gün seçimi tek hücreye işaretlenir.
  await cal.locator('[data-day$="-15"]').first().click();
  await expect(cal.locator("[data-selected='true']")).toHaveCount(1);

  // Saate tekrar tıklamak baloncuğu kapatır.
  await page.locator("[data-clock-button]").click();
  await expect(cal).toHaveCount(0);
});

test("takvim baloncuğu dünya saatlerini de gösterir", async ({ page }) => {
  await page.goto("./");
  await page.locator("[data-clock-button]").click();

  const world = page.locator("[data-world-clock]");
  await expect(world).toBeVisible();
  await expect(world.locator("[data-city]")).toHaveCount(8);
  // Her şehir satırı bir saat göstergesi taşır (HH:MM ya da HH.MM).
  const istanbul = world.locator('[data-city="istanbul"]');
  await expect(istanbul).toContainText(/İstanbul/);
  const text = (await istanbul.textContent()) ?? "";
  expect(text).toMatch(/\d{1,2}[:.]\d{2}/);
});

test("hafta görünümü tek haftayı gösterir ve hafta hafta gezdirir", async ({ page }) => {
  await page.goto("./");
  await page.locator("[data-clock-button]").click();
  const cal = page.locator("[data-calendar]");
  await expect(cal).toBeVisible();

  await cal.locator('[data-cal-mode="week"]').click();
  const grid = cal.locator("[data-week-grid]");
  await expect(grid).toBeVisible();
  await expect(grid.locator("[data-day]")).toHaveCount(7);
  await expect(grid.locator("[data-today]")).toHaveCount(1);

  // Sonraki hafta: başlık değişir, bugün işareti kaybolur.
  const title = cal.locator("[data-calendar-title]");
  const before = (await title.textContent()) ?? "";
  await cal.getByRole("button", { name: "Sonraki hafta" }).click();
  await expect(title).not.toHaveText(before);
  await expect(grid.locator("[data-today]")).toHaveCount(0);

  // Başlığa tıklamak bugüne döner.
  await title.click();
  await expect(title).toHaveText(before);
  await expect(grid.locator("[data-today]")).toHaveCount(1);

  // Aya geri dön: tam ay ızgarası gelir.
  await cal.locator('[data-cal-mode="month"]').click();
  await expect(grid).toBeHidden();
  await expect(cal.locator("[data-cal-mode][aria-pressed='true']")).toHaveText("Ay");
});

test("dünya saati şehirleri Denetim Masası'ndan seçilir", async ({ page }) => {
  await page.goto("./");
  await page.locator('.desktop-shortcut[data-app="control"]').click();
  const cp = page.getByRole("dialog", { name: "Denetim Masası" }).first();
  await expect(cp).toBeVisible();
  await cp.getByRole("button", { name: "Görünüm", exact: true }).click();
  const picker = cp.locator("[data-world-city-picker]");
  await expect(picker).toBeVisible();
  // Tokyo'yu kaldır, Paris'i ekle.
  await picker.locator('[data-world-city="tokyo"]').click();
  await picker.locator('[data-world-city="paris"]').click();
  await page.keyboard.press("Escape");

  await page.locator("[data-clock-button]").click();
  const world = page.locator("[data-world-clock]");
  await expect(world).toBeVisible();
  await expect(world.locator('[data-city="paris"]')).toBeVisible();
  await expect(world.locator('[data-city="tokyo"]')).toHaveCount(0);
  await expect(world.locator('[data-city="istanbul"]')).toBeVisible();
});
