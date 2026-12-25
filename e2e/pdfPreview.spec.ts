import { test, expect } from "@playwright/test";

/* PDF önizleme: Belgeler'deki örnek PDF seçilince alt panelde yerleşik
   PDF görüntüleyici açılır. Ana bilgisayar PDF'leri Electron köprüsüyle
   aynı yüzeyi kullanır ([data-host-pdf]); web demosunda köprü yoktur. */

test.describe("PDF önizleme", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "tek tarayıcı");

  test("ornek.pdf seçimi PDF görüntüleyiciyi açar", async ({ page }) => {
    await page.goto("./");
    await page.locator('.dock-button[data-app="files"]').click();
    await page.getByRole("button", { name: "Belgeler", exact: true }).click();

    const row = page.locator('[data-file-row="ornek.pdf"]');
    await expect(row).toBeVisible();
    await row.click();

    const preview = page.locator("[data-pdf-preview]");
    await expect(preview).toBeVisible();
    await expect(preview).toHaveAttribute("type", "application/pdf");
    await expect(preview).toHaveAttribute("title", "ornek.pdf PDF önizlemesi");
  });
});
