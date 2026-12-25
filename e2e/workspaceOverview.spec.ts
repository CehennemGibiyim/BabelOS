import { expect, test } from "@playwright/test";

/* Masaüstüne genel bakış: çalışma alanları ölçekli kartlarla gösterilir;
   boş karta tıklamak o masaüstüne, pencere kartına tıklamak pencereye
   geçip odaklanır. */

test.describe("Masaüstüne genel bakış", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "tek tarayıcı");

  test("boş masaüstüne ve pencereye kartlardan geçilir", async ({ page }) => {
    await page.goto("./");

    // Ayarlar → Görünüm → Çalışma Alanları: 2, sonra Dosyalar ws1'de.
    await page.locator('.dock-button[data-app="settings"]').click();
    const settings = page.getByRole("dialog", { name: "Ayarlar" });
    await settings.getByRole("button", { name: /Kişiselleştirme/ }).click();
    await settings.getByRole("button", { name: "2", exact: true }).click();
    await expect(page.locator(".dock-ws")).toBeVisible();
    await page.locator('.dock-button[data-app="files"]').click();
    const files = page.getByRole("dialog", { name: "Dosyalar" });
    await expect(files).toBeVisible();

    // Genel bakışı aç: ws1'de Dosyalar kartı, ws2 boş.
    await page.locator("[data-overview-button]").click();
    const overview = page.locator("[data-workspace-overview]");
    await expect(overview).toBeVisible();
    const card1 = page.locator('[data-ws-card="1"]');
    const card2 = page.locator('[data-ws-card="2"]');
    // Çip aria-label ile bulunur: klon metinleri hasText'i yanıltır.
    const chip = card1.getByRole("button", { name: "Dosyalar", exact: true });
    await expect(chip).toHaveCount(1);
    // Canlı küçük resim: pencerenin DOM klonu çipin içinde ölçeklenir.
    await expect(chip.locator("[data-thumb-for]")).toHaveCount(1);
    await expect(chip.locator(".ws-thumb-scale")).toHaveCount(1);
    await expect(card2).toContainText("Boş masaüstü");

    // Boş karta tıkla: ws2'ye geçilir, panel kapanır, Dosyalar gizlenir.
    await card2.locator(".ws-screen").click();
    await expect(overview).toBeHidden();
    await expect(page.locator(".dock-ws-dot.on")).toHaveText("2");
    await expect(files).toBeHidden();

    // Tekrar açıp Dosyalar kartına tıkla: ws1 + odak geri gelir.
    await page.locator("[data-overview-button]").click();
    await expect(overview).toBeVisible();
    await page.locator('[data-ws-card="1"]').getByRole("button", { name: "Dosyalar", exact: true }).click();
    await expect(overview).toBeHidden();
    await expect(files).toBeVisible();
    await expect(page.locator(".dock-ws-dot.on")).toHaveText("1");

    // Temizlik: Dosyalar'ı kapat, çalışma alanını 1'e geri al.
    await files.getByRole("button", { name: "Kapat" }).click();
    await settings.getByRole("button", { name: "1", exact: true }).click();
    await expect(page.locator(".dock-ws")).toBeHidden();
  });
});
