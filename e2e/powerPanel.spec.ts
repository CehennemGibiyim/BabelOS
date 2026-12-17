import { expect, test } from "@playwright/test";

/* Güç yönetimi: pil göstergesi, Denetim Masası → Güç, uyku modu ve uyanma. */

test("Denetim Masası → Güç: pil durumu ve eylemler görünür", async ({ page }) => {
  await page.goto("./");
  await page.locator('.desktop-shortcut[data-app="control"]').click();
  const cp = page.getByRole("dialog", { name: "Denetim Masası" }).first();
  await expect(cp).toBeVisible();

  await cp.getByRole("button", { name: "Güç", exact: true }).click();
  const panel = page.locator("[data-power-panel]");
  await expect(panel).toBeVisible();

  // Pil durumu: Battery API varsa canlı kart, yoksa dürüst sınır kartı — ikisinden biri.
  const live = page.locator("[data-testid='cp-battery']");
  const unavailable = page.locator("[data-testid='cp-battery-unavailable']");
  await expect(live.or(unavailable)).toHaveCount(1);

  // wakeLock satırı + güç eylemleri.
  await expect(page.getByTestId("cp-wakelock-toggle")).toBeVisible();
  await expect(page.getByTestId("cp-sleep")).toBeVisible();
});

test("uyku modu → ekran kararır → tıklayınca masaüstü geri gelir", async ({ page }) => {
  await page.goto("./");
  // Menübar güç menüsü → Uyku
  await page.getByRole("button", { name: "Kapat", exact: true }).click();
  await page.getByTestId("power-sleep").click();

  const sleep = page.getByTestId("sleep-screen");
  await expect(sleep).toBeVisible();
  // Masaüstü gizlendi
  await expect(page.locator(".desktop-icons")).toHaveCount(0);

  // Uyanma: tıklama
  await sleep.click();
  await expect(sleep).toHaveCount(0);
  await expect(page.locator(".desktop-icons").first()).toBeVisible();
});
