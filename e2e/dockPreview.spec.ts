import { expect, test } from "@playwright/test";

/* Dock önizlemesi: çalışan uygulama simgesine gelince canlı pencere
   küçük resmi gösterilir; satıra tıklamak pencereye geçirir. */

test.describe("Dock pencere önizlemesi", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "tek tarayıcı");

  test("canlı küçük resim gösterilir, satır tıklaması pencereye geçirir", async ({ page }) => {
    await page.goto("./");

    // İki masaüstü kur; Dosyalar ws1'de açık, sonra ws2'ye geç (gizlenir).
    await page.locator('.dock-button[data-app="settings"]').click();
    const settings = page.getByRole("dialog", { name: "Ayarlar" });
    await settings.getByRole("button", { name: /Kişiselleştirme/ }).click();
    await settings.getByRole("button", { name: "2", exact: true }).click();
    await page.locator('.dock-button[data-app="files"]').click();
    const files = page.getByRole("dialog", { name: "Dosyalar" });
    await expect(files).toBeVisible();
    await page.locator(".dock-ws-dot", { hasText: "2" }).click();
    await expect(files).toBeHidden();

    // Dosyalar simgesine gel: önizlemede canlı küçük resim + başlık görünür.
    const filesBtn = page.locator('.dock-button[data-app="files"][data-running="true"]');
    await filesBtn.hover();
    const preview = page.locator("[data-dock-preview]");
    await expect(preview).toBeVisible();
    await expect(preview.locator("[data-thumb-for]")).toHaveCount(1);
    await expect(preview.locator(".ws-thumb-scale")).toHaveCount(1);
    await expect(preview).toContainText("Dosyalar");

    // Satıra tıkla: ws1'e geçilir, Dosyalar görünür, önizleme kapanır.
    await preview.locator(".dock-preview-list li").first().click();
    await expect(page.locator(".dock-ws-dot.on")).toHaveText("1");
    await expect(files).toBeVisible();
    await expect(preview).toHaveCount(0);

    // Temizlik.
    await files.getByRole("button", { name: "Kapat" }).click();
    await settings.getByRole("button", { name: "1", exact: true }).click();
    await expect(page.locator(".dock-ws")).toBeHidden();
  });
});
