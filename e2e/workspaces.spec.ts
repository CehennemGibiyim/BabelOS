import { test, expect } from "@playwright/test";

/* Çoklu masaüstü: çalışma alanı sayısı, Ctrl+Alt+Ok geçişi, pencere izolasyonu. */

test.describe("Çoklu masaüstü", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "tek tarayıcı");

  test("çalışma alanı 2'ye çıkarılır; geçiş pencereyi gizler/gösterir", async ({ page }) => {
    await page.goto("./");

    // Ayarlar → Görünüm → Çalışma Alanları: 2
    await page.locator('.dock-button[data-app="settings"]').click();
    const settings = page.getByRole("dialog", { name: "Ayarlar" });
    await settings.getByRole("button", { name: "görünüm", exact: true }).click();
    await settings.getByRole("button", { name: "2", exact: true }).click();
    // Dock'ta çalışma alanı göstergesi açılır.
    await expect(page.locator(".dock-ws")).toBeVisible();
    await expect(page.locator(".dock-ws-dot")).toHaveCount(2);

    // Dosyalar ws1'de açılır ve görünür.
    await page.locator('.dock-button[data-app="files"]').click();
    const files = page.getByRole("dialog", { name: "Dosyalar" });
    await expect(files).toBeVisible();

    // Ctrl+Alt+Sağ: ws2'ye geç — pencere gizlenir, göstergede 2 aktif.
    await page.keyboard.press("Control+Alt+ArrowRight");
    await expect(files).toBeHidden();
    await expect(page.locator(".dock-ws-dot.on")).toHaveText("2");

    // Dock'tan ws1'e tıkla: pencere geri görünür.
    await page.locator(".dock-ws-dot", { hasText: "1" }).click();
    await expect(files).toBeVisible();
    await expect(page.locator(".dock-ws-dot.on")).toHaveText("1");

    // Geri al (sonraki testleri etkilemesin): önce Dosyalar'ı kapat ki
    // Ayarlar'ın "1" butonu üstte kalmasın.
    await files.getByRole("button", { name: "Kapat" }).click();
    await settings.getByRole("button", { name: "1", exact: true }).click();
    await expect(page.locator(".dock-ws")).toBeHidden();
  });
});
