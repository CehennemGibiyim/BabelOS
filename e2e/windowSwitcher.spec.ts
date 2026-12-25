import { expect, test } from "@playwright/test";

/* Alt+Tab hızlı geçişi: Alt basılıyken panel açılır ve Tab seçimi
   gezdirir; Alt bırakılınca seçili pencere odaklanır, Escape iptal eder. */

test.describe("Alt+Tab hızlı pencere geçişi", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "tek tarayıcı");

  test("Tab seçimi gezdirir, Alt bırakmak önceki pencereye geçirir", async ({ page }) => {
    await page.goto("./");

    // Ayarlar ve Dosyalar (ws1): Dosyalar son odaklanan pencere.
    await page.locator('.dock-button[data-app="settings"]').click();
    const settings = page.getByRole("dialog", { name: "Ayarlar" });
    await expect(settings).toBeVisible();
    await page.locator('.dock-button[data-app="files"]').click();
    const files = page.getByRole("dialog", { name: "Dosyalar" });
    await expect(files).toBeVisible();

    const switcher = page.locator("[data-window-switcher]");
    const selectedText = () => page.locator(".ws-switch-item.is-selected").innerText();
    const zOf = (app: string) => page.evaluate((a) => {
      const el = document.querySelector(`[data-app-id="${a}"]`);
      return el ? Number(getComputedStyle(el).zIndex || 0) : -1;
    }, app);

    // Alt+Tab: panel açılır, seçim bir önceki pencereye (Ayarlar) gelir.
    await page.keyboard.down("Alt");
    await page.keyboard.press("Tab");
    await expect(switcher).toBeVisible();
    await expect(page.locator(".ws-switch-item")).toHaveCount(2);
    // Canlı küçük resimler: her satırda pencere DOM klonu ölçeklenir.
    const firstItem = page.locator(".ws-switch-item").first();
    await expect(firstItem.locator("[data-thumb-for]")).toHaveCount(1);
    await expect(firstItem.locator(".ws-thumb-scale")).toHaveCount(1);
    await expect(page.locator("[data-thumb-for]")).toHaveCount(2);
    await expect.poll(selectedText).toContain("Ayarlar");

    // Bir Tab daha: seçim başa (Dosyalar) sarar.
    await page.keyboard.press("Tab");
    await expect.poll(selectedText).toContain("Dosyalar");

    // Escape iptal eder: panel kapanır, odak değişmez (Dosyalar hâlâ üstte).
    await page.keyboard.press("Escape");
    await expect(switcher).toBeHidden();
    await page.keyboard.up("Alt");
    expect(await zOf("files")).toBeGreaterThan(await zOf("settings"));

    // Hızlı Alt+Tab dokunuşu: bir önceki pencereye (Ayarlar) geçirir.
    await page.keyboard.down("Alt");
    await page.keyboard.press("Tab");
    await page.keyboard.up("Alt");
    await expect(switcher).toBeHidden();
    expect(await zOf("settings")).toBeGreaterThan(await zOf("files"));

    // Temizlik: Dosyalar'ı öne alıp kapat.
    await page.locator('.dock-button[data-app="files"]').click();
    await files.getByRole("button", { name: "Kapat" }).click();
  });
});
