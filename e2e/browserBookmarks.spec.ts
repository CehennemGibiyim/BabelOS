import { expect, test } from "@playwright/test";

/* Tarayıcı yer işaretleri: yıldız geçerli adresi işaretler/kaldırır,
   çip çubuğunda görünür, kaldırılabilir ve yeniden yüklemede kalır. */

test("browser bookmark star toggles, chip persists across reload", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="browser"]').click();
  const win = page.getByRole("dialog", { name: "Tarayıcı" }).first();
  await expect(win).toBeVisible();

  const star = win.locator("[data-bookmark-toggle]");
  await expect(star).toBeVisible();
  await expect(star).toHaveAttribute("aria-pressed", "false");

  const address = await win.getByRole("textbox", { name: "Web adresi" }).inputValue();
  expect(address).toMatch(/^https?:\/\//);
  const chip = win.locator(`[data-bookmark-chip="${address}"]`);

  // İşaretle: çip belirir.
  await star.click();
  await expect(star).toHaveAttribute("aria-pressed", "true");
  await expect(chip).toBeVisible();

  // Yıldızı tekrar tıklamak kaldırır.
  await star.click();
  await expect(star).toHaveAttribute("aria-pressed", "false");
  await expect(chip).toHaveCount(0);

  // Yeniden işaretle; sayfa yenilenince çip kalır.
  await star.click();
  await expect(chip).toBeVisible();
  await page.reload();
  await page.locator('.dock-button[data-app="browser"]').click();
  const win2 = page.getByRole("dialog", { name: "Tarayıcı" }).first();
  await expect(win2).toBeVisible();
  await expect(win2.locator(`[data-bookmark-chip="${address}"]`)).toBeVisible();

  // Çipteki × yer işaretini kaldırır.
  await win2.locator(`[data-bookmark-chip="${address}"]`).getByRole("button", { name: "Yer işaretini kaldır" }).click();
  await expect(win2.locator(`[data-bookmark-chip="${address}"]`)).toHaveCount(0);
});
