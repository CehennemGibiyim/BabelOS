import { expect, test } from "@playwright/test";

/* Super+/: kısayol yardımcısı paneli grup grup liste gösterir;
   Esc ve Super+/ ile kapanır, arka plan tıklaması da kapatır. */

test("Super+/ yardım panelini açar, Esc kapatır", async ({ page }) => {
  await page.goto("./");
  await page.keyboard.down("Meta");
  await page.keyboard.press("/");
  await page.keyboard.up("Meta");

  const help = page.locator("[data-shortcut-help]");
  await expect(help).toBeVisible();
  await expect(help).toContainText("Alt+Tab");
  await expect(help).toContainText("Klavye kısayolları");

  await page.keyboard.press("Escape");
  await expect(help).toBeHidden();

  // Super+/ tekrar açıp kapatır.
  await page.keyboard.down("Meta");
  await page.keyboard.press("/");
  await page.keyboard.up("Meta");
  await expect(help).toBeVisible();
  await page.keyboard.down("Meta");
  await page.keyboard.press("/");
  await page.keyboard.up("Meta");
  await expect(help).toBeHidden();
});
