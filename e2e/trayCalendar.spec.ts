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

test("ok tuşları seçili günü gezdirir, odak taşınır, özet güncellenir", async ({ page }) => {
  await page.goto("./");
  await page.locator("[data-clock-button]").click();
  const cal = page.locator("[data-calendar]");
  await expect(cal).toBeVisible();

  const selectedIso = async () => (await cal.locator("[data-selected='true']").getAttribute("data-day")) ?? "";
  const summary = cal.locator("[data-selected-date]");
  await expect(summary).toBeVisible();
  await expect(summary).toContainText(String(new Date().getFullYear()));

  // Bugün hücresini odakla; ok tuşları seçimi ve odağı bir gün/hafta kaydırır.
  await cal.locator("[data-today]").click();
  const day0 = await selectedIso();
  const t0 = new Date(`${day0}T00:00:00`).getTime();
  const sum0 = (await summary.textContent()) ?? "";

  await page.keyboard.press("ArrowRight");
  const day1 = await selectedIso();
  expect(new Date(`${day1}T00:00:00`).getTime() - t0).toBe(86_400_000);
  await expect(page.locator(":focus")).toHaveAttribute("data-day", day1);
  await expect(summary).not.toHaveText(sum0);

  await page.keyboard.press("ArrowDown");
  const day2 = await selectedIso();
  expect(new Date(`${day2}T00:00:00`).getTime() - new Date(`${day1}T00:00:00`).getTime()).toBe(7 * 86_400_000);
  await expect(page.locator(":focus")).toHaveAttribute("data-day", day2);

  // Home: haftabaşına (TR için Pazartesi) döner.
  await page.keyboard.press("Home");
  const homeDate = new Date(`${await selectedIso()}T00:00:00`);
  expect(homeDate.getDay()).toBe(1);

  // PageDown: bir ay ileri (gün kıskaçlansa bile ay değişir).
  const beforeMonth = homeDate.getMonth() + homeDate.getFullYear() * 12;
  await page.keyboard.press("PageDown");
  const pd = new Date(`${await selectedIso()}T00:00:00`);
  expect(pd.getMonth() + pd.getFullYear() * 12).toBe(beforeMonth + 1);
  await expect(page.locator(":focus")).toHaveAttribute("data-day", await selectedIso());
});

test("yıl görünümü 12 ayı gösterir, güne tıklamak ay görünümüne döner", async ({ page }) => {
  await page.goto("./");
  await page.locator("[data-clock-button]").click();
  const cal = page.locator("[data-calendar]");
  await expect(cal).toBeVisible();

  await cal.locator('[data-cal-mode="year"]').click();
  const grid = cal.locator("[data-year-grid]");
  await expect(grid).toBeVisible();
  await expect(grid.locator("[data-month]")).toHaveCount(12);
  await expect(grid.locator("[data-today]")).toHaveCount(1);
  await expect(grid.locator("[data-selected='true']")).toHaveCount(1);
  // Yıl görünümünde dünya saatleri gizlenir (odaklı seçici).
  await expect(cal.locator("[data-world-clock]")).toHaveCount(0);

  const title = cal.locator("[data-calendar-title]");
  const year = Number(((await title.textContent()) ?? "").trim());
  expect(year).toBe(new Date().getFullYear());

  // Sonraki yıl: başlık artar, bugün işareti kaybolur.
  await cal.getByRole("button", { name: "Sonraki yıl" }).click();
  await expect(title).toHaveText(String(year + 1));
  await expect(grid.locator("[data-today]")).toHaveCount(0);

  // Bir güne tıklamak ay görünümüne döner ve o günü seçer (ilk -15 = Ocak 15).
  await grid.locator('[data-day$="-15"]').first().click();
  await expect(grid).toBeHidden();
  await expect(cal.locator("[data-selected='true']")).toHaveAttribute("data-day", `${year + 1}-01-15`);
  await expect(title).toContainText(String(year + 1));
  await expect(cal.locator("[data-world-clock]")).toBeVisible();
});

test("geri sayım başlatılır, kalan gösterilir ve iptal edilir", async ({ page }) => {
  await page.goto("./");
  await page.locator("[data-clock-button]").click();
  const cal = page.locator("[data-calendar]");
  await expect(cal).toBeVisible();

  const timer = cal.locator("[data-tray-timer]");
  await expect(timer).toBeVisible();
  await timer.locator("[data-timer-minutes]").fill("1");
  await timer.locator("[data-timer-start]").click();

  const remaining = timer.locator("[data-timer-remaining]");
  await expect(remaining).toBeVisible();
  await expect(remaining).toHaveText(/^(01:00|00:5[0-9])$/);

  await timer.locator("[data-timer-cancel]").click();
  await expect(remaining).toBeHidden();
  await expect(timer.locator("[data-timer-minutes]")).toBeVisible();

  // Yıl görünümünde sayaç da gizlenir.
  await cal.locator('[data-cal-mode="year"]').click();
  await expect(timer).toBeHidden();
  await cal.locator('[data-cal-mode="month"]').click();
  await expect(timer).toBeVisible();
});

test("kronometre başlatılır, duraklatılır ve sıfırlanır", async ({ page }) => {
  await page.goto("./");
  await page.locator("[data-clock-button]").click();
  const cal = page.locator("[data-calendar]");
  await expect(cal).toBeVisible();
  const timer = cal.locator("[data-tray-timer]");

  await timer.locator('[data-timer-mode="stopwatch"]').click();
  const elapsed = timer.locator("[data-stopwatch-elapsed]");
  await expect(elapsed).toHaveText("00:00");
  await expect(timer.locator("[data-stopwatch-reset]")).toBeDisabled();

  // Başlat: süre ilerler.
  await timer.locator("[data-stopwatch-toggle]").click();
  await expect(timer.locator("[data-stopwatch-toggle]")).toHaveText("Duraklat");
  await expect.poll(async () => (await elapsed.textContent()) !== "00:00", { timeout: 5000 }).toBe(true);

  // Tur işaretle: iki tur satırı (süre + toplam) belirir.
  await timer.locator("[data-stopwatch-lap]").click();
  await page.waitForTimeout(1100);
  await timer.locator("[data-stopwatch-lap]").click();
  const lapRows = timer.locator("[data-stopwatch-lap-row]");
  await expect(lapRows).toHaveCount(2);
  await expect(lapRows.first()).toContainText("Tur 1");
  await expect(lapRows.nth(1)).toContainText("Tur 2");
  await expect(lapRows.nth(1)).toContainText(/toplam 00:/);

  // Duraklat: süre sabitlenir.
  await timer.locator("[data-stopwatch-toggle]").click();
  const frozen = (await elapsed.textContent()) ?? "";
  expect(frozen).not.toBe("00:00");
  await page.waitForTimeout(700);
  await expect(elapsed).toHaveText(frozen);

  // Sıfırla başa döner ve turları temizler.
  await timer.locator("[data-stopwatch-reset]").click();
  await expect(elapsed).toHaveText("00:00");
  await expect(timer.locator("[data-stopwatch-lap-row]")).toHaveCount(0);
  await expect(timer.locator("[data-stopwatch-reset]")).toBeDisabled();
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

test("geri sayım hazır süre çipleri tek tıkla başlatır", async ({ page }) => {
  await page.goto("./");
  await page.locator("[data-clock-button]").click();
  const cal = page.locator("[data-calendar]");
  await expect(cal).toBeVisible();
  const timer = cal.locator("[data-tray-timer]");
  await expect(timer).toBeVisible();

  // 5 dk çipi: girişle uğraşmadan kalan süreyle başlar.
  await timer.locator('[data-timer-preset="5"]').click();
  const remaining = timer.locator("[data-timer-remaining]");
  await expect(remaining).toBeVisible();
  await expect(remaining).toHaveText(/^05:00$|^04:5[0-9]$/);
  await timer.locator("[data-timer-cancel]").click();
  await expect(timer.locator("[data-timer-minutes]")).toBeVisible();

  // 1 dk çipi de aynı yoldan başlar.
  await timer.locator('[data-timer-preset="1"]').click();
  await expect(remaining).toHaveText(/^01:00$|^00:5[0-9]$/);
  await timer.locator("[data-timer-cancel]").click();
});
