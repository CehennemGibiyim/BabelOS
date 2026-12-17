import { expect, test } from "@playwright/test";

/* KODLANABİLİRLİK: yaz → çalıştır → uygulama olarak kur → launcher'dan çalıştır.
   Dosyalar'da .html oluştur → Kod Stüdyosu'nda düzenle → kaydet → kalıcı uygulama. */

test("kendi uygulamanı yaz, kur ve çalıştır", async ({ page }) => {
  await page.goto("./");

  // 1) Dosyalar'da yeni HTML dosyası oluştur.
  await page.locator('.dock-button[data-app="files"]').click();
  const files = page.getByRole("dialog", { name: "Dosyalar" });
  await files.getByRole("button", { name: "＋ dosya" }).click();
  await files.getByRole("textbox").first().fill("hayalim.html");
  await files.getByRole("button", { name: "Oluştur" }).click();
  const row = files.locator('[data-file-row="hayalim.html"]');
  await expect(row).toBeVisible();

  // 2) Çift tık → Kod Stüdyosu önizleme modunda açılır (.html → runFile).
  await row.dblclick();
  const studio = page.getByRole("dialog", { name: "Kod Stüdyosu" }).first();
  await expect(studio).toBeVisible();

  // 3) Kod sekmesine geç, uygulamanın kaynağını yaz.
  await studio.getByRole("button", { name: "kod", exact: true }).click();
  const editor = studio.getByLabel("Kod düzenleyici");
  await editor.fill(
    '<!doctype html><html><body style="font-family:sans-serif;background:#0f172a;color:#e2e8f0">' +
      '<h1 data-testid="my-app-title">Hayalim Uygulaması</h1>' +
      '<p>BabelOS\'ta kendi uygulamam.</p></body></html>',
  );

  // 4) Kaydet (fs'e) + Uygulama olarak kaydet (kalıcı custom app).
  await studio.getByRole("button", { name: "Kaydet", exact: true }).click();
  await studio.getByRole("button", { name: "Uygulama olarak kaydet" }).click();
  await expect(page.getByText("Hayalim Uygulaması olarak kaydedildi")).toBeVisible();

  // 5) Launcher'da görünür → açılır → iframe çalışır.
  await page.locator(".launcher-button").click();
  await page.locator(".launcher-search input").fill("hayalim");
  const entry = page.locator(".launcher-app", { hasText: "hayalim" });
  await expect(entry).toBeVisible();
  await entry.click();
  const appWin = page.getByRole("dialog", { name: "hayalim" }).first();
  await expect(appWin).toBeVisible();
  // İçerik iframe (srcdoc) içinde — frameLocator ile erişilir.
  const frame = page.frameLocator('iframe[title="hayalim"]');
  await expect(frame.getByTestId("my-app-title")).toHaveText("Hayalim Uygulaması");
});

test("Dosyalar'dan .html kurulumu butonu çalışır", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="files"]').click();
  const files = page.getByRole("dialog", { name: "Dosyalar" });

  await files.getByRole("button", { name: "＋ dosya" }).click();
  await files.getByRole("textbox").first().fill("mini-site.html");
  await files.getByRole("button", { name: "Oluştur" }).click();
  const row = files.locator('[data-file-row="mini-site.html"]');
  await expect(row).toBeVisible();

  // Seç → seçim çubuğunda .html'e özel "Uygulama olarak kur" butonu.
  await files.locator('[data-file-row="mini-site.html"] [aria-label^="Dosya:"]').click();
  await files.getByRole("button", { name: "Uygulama olarak kur" }).click();
  await expect(page.getByText("mini-site kuruldu")).toBeVisible();

  // Launcher'da listelenir.
  await page.locator(".launcher-button").click();
  await page.locator(".launcher-search input").fill("mini-site");
  await expect(page.locator(".launcher-app", { hasText: "mini-site" })).toBeVisible();
});
