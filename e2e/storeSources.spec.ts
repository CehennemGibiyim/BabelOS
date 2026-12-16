import { test, expect } from "@playwright/test";

/* Mağaza harici kaynakları: Microsoft Store / Google Play / Chrome Web Store. */

test.describe("Mağaza kaynakları", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "tek tarayıcı");

  test("harici kaynak seçilir; canlı çerçeve + çevrimdışı ayna görünür", async ({ page }) => {
    await page.goto("./");
    await page.locator('.dock-button[data-app="store"]').click();
    const store = page.getByRole("dialog", { name: "Mağaza" });

    // Kaynak barı: yerel + üç harici mağaza.
    const tabs = store.getByRole("tablist", { name: "Mağaza kaynakları" });
    await expect(tabs.getByRole("tab", { name: "BabelOS Mağazası" })).toBeVisible();
    await expect(tabs.getByRole("tab", { name: "Microsoft Store" })).toBeVisible();

    // Google Play kaynağına geç → canlı çerçeve + katalog aynası.
    await tabs.getByRole("tab", { name: "Google Play" }).click();
    const src = store.locator('[data-store-source="play"]');
    await expect(src).toBeVisible();
    await expect(src.locator("iframe")).toBeVisible();
    // Ayna: WhatsApp web karşılığıyla "Çalıştır" sunar.
    const whatsapp = src.locator("[data-mirror-app]", { hasText: "WhatsApp" });
    await expect(whatsapp.getByRole("button", { name: "Çalıştır" })).toBeVisible();

    // Çalıştır → BabelOS tarayıcısı web karşılığıyla açılır.
    await whatsapp.getByRole("button", { name: "Çalıştır" }).click();
    await expect(page.getByRole("dialog", { name: "Babel Web" })).toBeVisible();

    // Chrome Web Store kaynağı da açılır.
    await tabs.getByRole("tab", { name: "Chrome Web Store" }).click();
    await expect(store.locator('[data-store-source="cws"]')).toBeVisible();

    // Yerel mağazaya geri dön.
    await tabs.getByRole("tab", { name: "BabelOS Mağazası" }).click();
    await expect(store.locator("[data-store-source]")).toHaveCount(0);
  });
});
