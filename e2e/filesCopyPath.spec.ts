import { expect, test } from "@playwright/test";

/* Dosyalar: bağlam menüsündeki "Yolu kopyala" mutlak yolu OS panosuna yazar.
   Test, pano izinlerine takılmamak için clipboard.writeText'i yakalayan
   bir stub kurar. */

test("Yolu kopyala, öğenin mutlak yolunu panoya yazar", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          (window as unknown as Record<string, unknown>).__copiedPath = text;
        },
      },
    });
  });

  await page.goto("./");
  await page.locator('.dock-button[data-app="files"]').click();
  const win = page.locator('[data-window-id^="files-"]').first();
  await expect(win).toBeVisible();

  const row = win.locator("[data-file-row]").first();
  await expect(row).toBeVisible();
  const name = await row.getAttribute("data-file-row");

  await row.click({ button: "right" });
  const item = page.locator("[data-files-copy-path]");
  await expect(item).toBeVisible();
  await item.click();

  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as Record<string, unknown>).__copiedPath as string | undefined),
    )
    .toBe(`/home/babel/${name}`);
});
