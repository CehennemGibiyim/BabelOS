import { test, expect } from "@playwright/test";

/* Mağaza harici kaynakları: Microsoft Store / Google Play / Chrome Web Store. */

test.describe("Mağaza kaynakları", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "tek tarayıcı");

  test("harici kaynak seçilir; web karşılığı gerçek sekmede açılır", async ({ page }) => {
    await page.context().route("https://web.whatsapp.com/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "WhatsApp test page" }));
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

    // Chrome Web Store kaynağı da açılır.
    await tabs.getByRole("tab", { name: "Chrome Web Store" }).click();
    await expect(store.locator('[data-store-source="cws"]')).toBeVisible();

    // Yerel mağazaya geri dön.
    await tabs.getByRole("tab", { name: "BabelOS Mağazası" }).click();
    await expect(store.locator("[data-store-source]")).toHaveCount(0);

    // Web demo: Çalıştır, engellenebilecek bir iframe içine değil gerçek yeni sekmeye gider.
    await tabs.getByRole("tab", { name: "Google Play" }).click();
    const launched = page.context().waitForEvent("page");
    await src.getByRole("button", { name: "Çalıştır" }).first().click();
    const webApp = await launched;
    await expect(webApp).toHaveURL("https://web.whatsapp.com/");
    await expect(webApp.getByText("WhatsApp test page")).toBeVisible();
    await webApp.close();
  });

  test("TWA köprüsü assetlinks.json üretir", async ({ page }) => {
    await page.goto("./");
    await page.locator('.dock-button[data-app="store"]').click();
    const store = page.getByRole("dialog", { name: "Mağaza" });
    await store.getByRole("tab", { name: "Google Play" }).click();

    // Web karşılığı olan uygulamalar TWA adayı rozeti taşır.
    await expect(store.locator("[data-twa-candidate]").first()).toBeVisible();

    // Geçerli alanlar → üretilmiş dosya görünür.
    await store.getByLabel("Paket adı (package name)").fill("com.ornek.uygulama");
    await store.getByLabel("İmza parmak izi (SHA-256)").fill("AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD");
    const ready = store.locator("[data-twa-ready]");
    await expect(ready).toBeVisible();
    await expect(ready.locator("pre")).toContainText("com.ornek.uygulama");
    await expect(ready.getByRole("button", { name: "assetlinks.json indir" })).toBeVisible();

    // Geçersiz parmak izi → uyarı, dosya yok.
    await store.getByLabel("İmza parmak izi (SHA-256)").fill("bozuk");
    await expect(ready).toHaveCount(0);
    await expect(store.getByText("20 çift hex, iki noktalı (AA:BB:...)")).toBeVisible();
  });

  test("Windows uyumluluk kartı Microsoft Store kaynağında görünür", async ({ page }) => {
    await page.goto("./");
    await page.locator('.dock-button[data-app="store"]').click();
    const store = page.getByRole("dialog", { name: "Mağaza" });
    await store.getByRole("tab", { name: "Microsoft Store" }).click();
    const wc = store.locator("[data-win-compat]");
    await expect(wc).toBeVisible();
    await expect(wc).toContainText("Web demosunda kapalı");
    await expect(wc).toContainText("Wine + DXVK");
    await expect(wc).toContainText("anti-cheat");
    // Yerel mağazada görünmez.
    await store.getByRole("tab", { name: "BabelOS Mağazası" }).click();
    await expect(store.locator("[data-win-compat]")).toHaveCount(0);
  });

  test("Android Runtime durum kartı Play kaynağında görünür", async ({ page }) => {
    await page.goto("./");
    await page.locator('.dock-button[data-app="store"]').click();
    const store = page.getByRole("dialog", { name: "Mağaza" });
    await store.getByRole("tab", { name: "Google Play" }).click();
    const art = store.locator("[data-android-runtime]");
    await expect(art).toBeVisible();
    await expect(art).toContainText("Web demosunda kapalı");
    await expect(art).toContainText("Waydroid");
    // Yerel mağazada görünmez.
    await store.getByRole("tab", { name: "BabelOS Mağazası" }).click();
    await expect(store.locator("[data-android-runtime]")).toHaveCount(0);
  });
});
