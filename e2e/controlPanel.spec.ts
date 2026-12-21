import { test, expect } from "@playwright/test";

/* Denetim Masası — Windows Control Panel'in dört kategorisi:
   Programlar ve Özellikler (liste + arama + kaldırma), Sistem (donanım
   bilgisi), Görünüm (masaüstü seçenekleri) ve Ağ (bağlantı denemesi). */

test.describe("Denetim Masası", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "tek tarayıcı");

  test("dört kategori sırayla açılır ve programlar listesi çalışır", async ({ page }) => {
    await page.goto("./");
    await page.getByTitle("Denetim Masası").click();
    const nav = page.locator(".cp-nav");
    await expect(nav).toBeVisible();

    // Programlar ve Özellikler (varsayılan): yerleşik + Denetim Masası bile listede.
    const list = page.locator("[data-program-list]");
    await expect(list).toBeVisible();
    await expect(page.locator('[data-program="terminal"]')).toBeVisible();
    await expect(page.locator('[data-program="control"]')).toBeVisible();
    await expect(page.locator('[data-program="settings"]')).toBeVisible();

    // Arama filtresi.
    await page.getByLabel("Program ara").fill("terminal");
    await expect(page.locator("[data-program-list] li")).toHaveCount(1);
    await page.getByLabel("Program ara").fill("");

    // Sistem kategorisi: gerçek donanım/çevre bilgisi satırları.
    await nav.locator(".cp-nav-item", { hasText: "Sistem" }).click();
    const info = page.locator("[data-system-info]");
    await expect(info).toBeVisible();
    await expect(info).toContainText("BabelOS");
    await expect(info).toContainText(/×\d/); // ekran çözünürlüğü

    // Ağ kategorisi: durum + bağlantı denemesi sonucu.
    await nav.locator(".cp-nav-item", { hasText: "Ağ" }).click();
    const net = page.locator("[data-network]");
    await expect(net).toBeVisible();
    await page.getByRole("button", { name: "Bağlantıyı dene" }).click();
    await expect(net.getByRole("status")).toBeVisible();
  });

  test("Görünüm kategorisi masaüstü seçeneklerini anında uygular", async ({ page }) => {
    await page.goto("./");
    await expect(page.locator(".desktop-clock, .clock")).toBeVisible();
    await page.getByTitle("Denetim Masası").click();
    await page.locator(".cp-nav-item", { hasText: "Görünüm" }).click();

    // Saati kapat → masaüstünden kaybolur; geri aç → döner.
    const clockRow = page.locator("label", { hasText: "Masaüstü saati" });
    await clockRow.click();
    await expect(page.locator(".desktop-clock, .clock")).toHaveCount(0);
    await clockRow.click();
    await expect(page.locator(".desktop-clock, .clock")).toBeVisible();

    // Duvar kâğıdı seçici (Appearance) Görünüm sekmesine gömülü.
    await expect(page.locator(".wall-option").first()).toBeVisible();
  });

  test("Uyumluluk paneli Wine durumunu ve onaylı kurulum ilerlemesini gösterir", async ({ page }) => {
    let installed = false;
    await page.route("**/babelapi/runtime/wine", (route) => route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ runtime: "wine", available: true, ready: installed, installed: { wine: installed, "wine-mono": installed, winetricks: installed } }),
    }));
    await page.route("**/babelapi/runtime/wine/install", (route) => route.fulfill({
      status: 202, contentType: "application/json", body: JSON.stringify({ id: "a".repeat(32), state: "authorizing" }),
    }));
    await page.route("**/babelapi/runtime/wine/tasks/*", (route) => {
      installed = true;
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ id: "a".repeat(32), state: "succeeded", log: ["Kurulum tamamlandı."] }) });
    });
    page.on("dialog", (dialog) => void dialog.accept());
    await page.goto("./");
    await page.getByTitle("Denetim Masası").click();
    await page.locator(".cp-nav-item", { hasText: "Uyumluluk" }).click();
    const status = page.locator("[data-wine-runtime-status]");
    await expect(status).toContainText("Wine modülü");
    await expect(status).toContainText("kurulu değil");
    await expect(status).toContainText("sudo babel-runtime-wine install");
    await page.locator("[data-wine-install]").click();
    await expect(page.locator("[data-wine-install-task]")).toContainText("Kurulum tamamlandı");
    await expect(status).toContainText("Wine + Wine Mono + Winetricks kurulu");
  });

  test("Babel Guard confirms quarantine and warns on explicit restore", async ({ page }) => {
    let items: Array<{ id: string; name: string; storedAt: string; size: number }> = [];
    const id = "a".repeat(32);
    await page.route("**/babelapi/runtime/clamav**", async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname.endsWith("/quarantine") && route.request().method() === "POST") {
        items = [{ id, name: "suspicious.bin", storedAt: "2026-12-13T00:00:00Z", size: 1024 }];
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ state: "quarantined", id, name: "suspicious.bin" }) });
      }
      if (url.pathname.endsWith(`/quarantine/${id}/restore`)) {
        items = [];
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ state: "restored", warning: true }) });
      }
      if (url.pathname.endsWith("/quarantine"))
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items }) });
      if (url.pathname.endsWith("/scan"))
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ state: "detected", output: "test signature" }) });
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ runtime: "clamav", installed: true, version: "ClamAV test", database: true, databaseAgeSeconds: 3600, fresh: true, timerEnabled: true, ready: true }) });
    });
    page.on("dialog", (dialog) => void dialog.accept());
    await page.goto("./");
    await page.getByTitle("Denetim Masası").click();
    await page.locator(".cp-nav-item", { hasText: "Güvenlik" }).click();
    const guard = page.getByTestId("babel-guard-panel");
    await guard.getByRole("textbox", { name: "Kullanıcı dizinindeki dosya veya klasör yolu" }).fill("Documents/suspicious.bin");
    await guard.getByRole("button", { name: "Tara" }).click();
    await expect(guard).toContainText("Tehdit algılandı");
    await guard.getByRole("button", { name: "Tekrar tara ve karantinaya taşı" }).click();
    await expect(guard).toContainText("Dosya karantinaya taşındı");
    await expect(guard).toContainText("suspicious.bin");
    await guard.getByRole("button", { name: "Geri yükle" }).click();
    await expect(guard).toContainText("Dosya geri yüklendi");
    await expect(guard).toContainText("hâlâ zararlı olabilir");
  });

  test("Güvenlik, Bluetooth ve Donanım/Ses kategorileri açılır", async ({ page }) => {
    await page.goto("./");
    await page.getByTitle("Denetim Masası").click();
    const nav = page.locator(".cp-nav");

    // Güvenlik: imza/anahtar/CSP künyesi.
    await nav.locator(".cp-nav-item", { hasText: "Güvenlik" }).click();
    const sec = page.locator("[data-sec-panel]");
    await expect(sec).toBeVisible();
    await expect(sec).toContainText("Ana CSP");
    await expect(sec).toContainText("İmzalı eklentiler");
    await expect(sec).toContainText("Güvenilen anahtarlar");
    const guard = page.getByTestId("babel-guard-panel");
    await expect(guard).toBeVisible();
    await expect(guard).toContainText("Babel Guard");
    // The static web demo has no host scanner; it must not pretend it does.
    await expect(guard).toContainText("Yerel motor kullanılamıyor");
    await expect(guard.getByRole("button", { name: "Tara" })).toBeDisabled();

    // Bluetooth: Web Bluetooth destek satırı + eşleştirme butonu.
    await nav.locator(".cp-nav-item", { hasText: "Bluetooth" }).click();
    const bt = page.locator("[data-bt-panel]");
    await expect(bt).toBeVisible();
    await expect(bt).toContainText("Web Bluetooth");

    // Donanım ve Ses: tarama → aygıt listesi.
    await nav.locator(".cp-nav-item", { hasText: "Donanım ve Ses" }).click();
    const hws = page.locator("[data-hws-panel]");
    await expect(hws).toBeVisible();
    await hws.getByRole("button", { name: "Ses aygıtlarını tara" }).click();
    // Ortamda ses cihazı olmasa bile sayaç görünür (0 aygıt — dürüst sonuç).
    await expect(hws).toContainText(/\d+ aygıt/);
    await expect(hws).toContainText("PipeWire");
  });

  test("Uyumluluk merkezi üç ayağı toplar", async ({ page }) => {
    await page.goto("./");
    await page.getByTitle("Denetim Masası").click();
    const nav = page.locator(".cp-nav");

    await nav.locator(".cp-nav-item", { hasText: "Uyumluluk" }).click();
    const compat = page.locator("[data-compat-panel]");
    await expect(compat).toBeVisible();

    // Üç kart: Windows, Android, Mağazalar.
    const cards = compat.locator("[data-compat-card]");
    await expect(cards).toHaveCount(3);
    await expect(compat).toContainText("Windows uygulamaları (.exe)");
    await expect(compat).toContainText("Wine + DXVK");
    await expect(compat).toContainText("Android uygulamaları (.apk)");
    await expect(compat).toContainText("Waydroid");
    await expect(compat).toContainText("Mağazalar");
    await expect(compat).toContainText("TWA");
    // ISO yol haritası özeti.
    await expect(compat).toContainText("ISO entegrasyon sırası");
    // Her kartın belge linki GitHub'da.
    const link = cards.first().getByRole("link", { name: "Belge" });
    await expect(link).toHaveAttribute("href", /docs\/WINE-COMPAT\.md/);
  });

  test("kurulan program listede görünür ve Kaldır ile silinir", async ({ page }) => {
    // Fabrika uygulaması gibi kurulmuş bir program ekle (localStorage → reload).
    await page.goto("./");
    await page.evaluate(() => {
      localStorage.setItem("babelos.customapps.v1", JSON.stringify([
        { id: "demoprog", name: "Deneme Programı", icon: "🧪", html: "<h1>deneme</h1>", desc: "deneme", provider: "test", source: "forge", createdAt: 1, shortcut: false },
      ]));
    });
    await page.reload();

    await page.getByTitle("Denetim Masası").click();
    await page.getByLabel("Program ara").fill("Deneme");
    const row = page.locator('[data-program="custom:demoprog"]');
    await expect(row).toBeVisible();
    await expect(row).toContainText("fabrika");

    // Kaldır (confirm dialoğunu onayla) → listeden düşer.
    page.once("dialog", (d) => void d.accept());
    await row.getByRole("button", { name: "Kaldır" }).click();
    await expect(row).toHaveCount(0);
    await expect(page.locator("[data-program-list] li")).toHaveCount(0);
  });
});
