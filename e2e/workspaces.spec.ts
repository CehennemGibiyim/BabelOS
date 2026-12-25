import { test, expect } from "@playwright/test";

/* Çoklu masaüstü: çalışma alanı sayısı, Ctrl+Alt+Ok geçişi, pencere izolasyonu. */

test.describe("Çoklu masaüstü", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "tek tarayıcı");

  test("çalışma alanı 2'ye çıkarılır; geçiş pencereyi gizler/gösterir", async ({ page }) => {
    await page.goto("./");

    // Ayarlar → Görünüm → Çalışma Alanları: 2
    await page.locator('.dock-button[data-app="settings"]').click();
    const settings = page.getByRole("dialog", { name: "Ayarlar" });
    await settings.getByRole("button", { name: /Kişiselleştirme/ }).click();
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
  test("Super+1..4 doğrudan masaüstü seçer, Super+Shift+rakam pencere taşır", async ({ page }) => {
    await page.goto("./");

    // 3 masaüstü kur; Dosyalar ws1'de açık ve odaklı.
    await page.locator('.dock-button[data-app="settings"]').click();
    const settings = page.getByRole("dialog", { name: "Ayarlar" });
    await settings.getByRole("button", { name: /Kişiselleştirme/ }).click();
    await settings.getByRole("button", { name: "3", exact: true }).click();
    await page.locator('.dock-button[data-app="files"]').click();
    const files = page.getByRole("dialog", { name: "Dosyalar" });
    await expect(files).toBeVisible();

    // Super+2: ws2'ye geç, Dosyalar gizlenir.
    await page.keyboard.press("Meta+Digit2");
    await expect(page.locator(".dock-ws-dot.on")).toHaveText("2");
    await expect(files).toBeHidden();

    // Super+4: sayı aşılır, hiçbir şey değişmez.
    await page.keyboard.press("Meta+Digit4");
    await expect(page.locator(".dock-ws-dot.on")).toHaveText("2");

    // Super+1: geri dönülür.
    await page.keyboard.press("Meta+Digit1");
    await expect(page.locator(".dock-ws-dot.on")).toHaveText("1");
    await expect(files).toBeVisible();

    // Super+Shift+3: en üst pencere (Dosyalar) ws3'e taşınır.
    await page.keyboard.press("Meta+Shift+Digit3");
    await expect(files).toBeHidden();
    await expect(page.locator(".dock-ws-dot.on")).toHaveText("1");

    // Super+3: Dosyalar ws3'te görünür.
    await page.keyboard.press("Meta+Digit3");
    await expect(files).toBeVisible();
    await expect(page.locator(".dock-ws-dot.on")).toHaveText("3");

    // Temizlik: Dosyalar'ı kapat, ws1'e dön, sayıyı 1'e al.
    await files.getByRole("button", { name: "Kapat" }).click();
    await page.keyboard.press("Meta+Digit1");
    await settings.getByRole("button", { name: "1", exact: true }).click();
    await expect(page.locator(".dock-ws")).toBeHidden();
  });

});
