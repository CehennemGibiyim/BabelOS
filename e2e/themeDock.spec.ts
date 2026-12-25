import { test, expect } from "@playwright/test";

/* Tema (koyu/aydınlık/sistem) + dock pencere önizlemesi. */

test.describe("Tema ve dock önizleme", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "tek tarayıcı");

  test("Ayarlar → Görünüm: aydınlık tema document'e uygulanır", async ({ page }) => {
    await page.goto("./");
    // Varsayılan koyu.
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe("dark");

    await page.locator('.dock-button[data-app="settings"]').click();
    const settings = page.getByRole("dialog", { name: "Ayarlar" });
    await settings.getByRole("button", { name: /Kişiselleştirme/ }).click();
    await settings.getByRole("button", { name: "Aydınlık" }).click();

    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe("light");
    // Gövde zemini açık palete döner.
    await expect
      .poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor))
      .toBe("rgb(233, 237, 246)");

    // Sistem teması seçeneği de çalışır (media query'e bağlanır).
    await settings.locator(".win-settings-content").getByRole("button", { name: "Sistem" }).click();
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toMatch(/light|dark/);

    // Koyuya geri dön — sonraki testler etkilenmesin.
    await settings.getByRole("button", { name: "Koyu" }).click();
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe("dark");
  });

  test("taskbar auto-hide: ayarı açınca dock gizlenir, alt kenar odağıyla görünür", async ({ page }) => {
    await page.goto("./");
    await page.locator('.dock-button[data-app="settings"]').click();
    const settings = page.getByRole("dialog", { name: "Ayarlar" });
    await settings.getByRole("button", { name: /Kişiselleştirme/ }).click();
    const autoHide = settings.getByRole("switch", { name: "Görev çubuğunu otomatik gizle" });
    await autoHide.check();
    const dock = page.locator(".dock");
    await expect(dock).toHaveAttribute("data-autohide", "true");
    await page.locator(".dock-reveal").hover();
    await expect(dock).toBeInViewport();
    await autoHide.uncheck();
    await expect(dock).toHaveAttribute("data-autohide", "false");
  });

  test("dock: açık pencere üzerine gelince önizleme kartı açılır", async ({ page }) => {
    await page.goto("./");
    // Dosyalar'ı aç → dock'ta running.
    await page.locator('.dock-button[data-app="files"]').click();
    const filesBtn = page.locator('.dock-button[data-app="files"]');
    await expect(filesBtn).toHaveAttribute("data-running", "true");

    // Tıklama önizlemeyi kapatır; uzaklaşıp yeniden gelince açılır.
    const previewEarly = page.locator("[data-dock-preview]");
    await expect(previewEarly).toHaveCount(0);
    await page.locator(".desktop").hover({ position: { x: 12, y: 220 } });
    await filesBtn.hover();
    const preview = page.locator("[data-dock-preview]");
    await expect(preview).toBeVisible();
    await expect(preview).toContainText("Dosyalar");

    // Başka yere gelince kapanır.
    await page.locator(".desktop").hover({ position: { x: 12, y: 220 } });
    await expect(preview).toHaveCount(0);
  });
});
