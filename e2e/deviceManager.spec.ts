import { expect, test } from "@playwright/test";

/* Denetim Masası → Aygıt Yöneticisi: tarayıcı aygıtları bölümler hâlinde
   listelenir, yenileme çalışır. (babeld envanteri demo'da yoktur;
   tarayıcı envanteri her koşulda Sistem bölümünü doldurur.) */

test.describe("Aygıt Yöneticisi", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "tek tarayıcı");

  test("sekme açılır, sistem bölümü görünür ve yenileme çalışır", async ({ page }) => {
    await page.goto("./");
    await page.getByTitle("Denetim Masası").click();
    await page.locator(".cp-nav-item", { hasText: "Aygıt Yöneticisi" }).click();

    const panel = page.locator("[data-devices-panel]");
    await expect(panel).toBeVisible();
    await expect(panel).toContainText("Sistem");
    await expect(panel).toContainText(/\d+ aygıt/);

    const refresh = page.getByRole("button", { name: "Yenile" });
    await expect(refresh).toBeVisible();
    await refresh.click();
    await expect(panel).toContainText(/\d+ aygıt/);

    // Demo ortamında babeld yok: sahte blok aygıtlarına Bağla düğmesi sunulmaz.
    await expect(panel.getByRole("button", { name: "Bağla" })).toHaveCount(0);
  });
});
