import { expect, test } from "@playwright/test";

/* Sessiz saatler: Denetim Masası'ndan etkinleştirilen aralıkta zil
   simgesi sessiz durumuna geçer (manuel sessiz kapalıyken bile). */

test("sessiz saatler aralığında zil sessiz durumunu gösterir", async ({ page }) => {
  await page.goto("./");
  await page.locator('.desktop-shortcut[data-app="control"]').click();
  const cp = page.getByRole("dialog", { name: "Denetim Masası" }).first();
  await expect(cp).toBeVisible();
  await cp.getByRole("button", { name: "Görünüm", exact: true }).click();

  const card = cp.locator("[data-quiet-hours]");
  await expect(card).toBeVisible();
  await card.locator("[data-quiet-hours-enabled]").click();
  // Günün tamamını kapsayan aralık: 00:00–23:59.
  await card.locator("[data-quiet-start]").fill("00:00");
  await card.locator("[data-quiet-end]").fill("23:59");
  await page.keyboard.press("Escape");

  const bell = page.locator("[data-notif-button]");
  await expect(bell).toHaveAttribute("aria-label", /Rahatsız etmeyin/);
});

test("aralık dışı saatte zil sessiz değildir", async ({ page }) => {
  await page.goto("./");
  const now = new Date();
  const fmt = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const start = new Date(now.getTime() + 2 * 3_600_000);
  const end = new Date(now.getTime() + 3 * 3_600_000);

  await page.locator('.desktop-shortcut[data-app="control"]').click();
  const cp = page.getByRole("dialog", { name: "Denetim Masası" }).first();
  await expect(cp).toBeVisible();
  await cp.getByRole("button", { name: "Görünüm", exact: true }).click();

  const card = cp.locator("[data-quiet-hours]");
  await card.locator("[data-quiet-hours-enabled]").click();
  await card.locator("[data-quiet-start]").fill(fmt(start));
  await card.locator("[data-quiet-end]").fill(fmt(end));
  await page.keyboard.press("Escape");

  const bell = page.locator("[data-notif-button]");
  await expect(bell).not.toHaveAttribute("aria-label", /Rahatsız etmeyin/);
});
