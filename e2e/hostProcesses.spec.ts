import { expect, test } from "@playwright/test";

test("Monitor web demosunda ana bilgisayar süreçleri uydurmaz", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="monitor"]').click();
  const panel = page.locator("[data-host-processes]");
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("Web demosunda ana bilgisayar süreç listesi yoktur");
  // Demo ortamında sahte host satırlarına Sonlandır düğmesi sunulmaz.
  await expect(panel.getByRole("button", { name: "Sonlandır" })).toHaveCount(0);
});

test("Monitor performans geçmişi grafiği web demosunda örnek veriyle birikir", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="monitor"]').click();
  const win = page.locator(".os-window").filter({ hasText: "Performans geçmişi" });
  await expect(win).toBeVisible();

  const chart = win.locator("[data-perf-chart]");
  await expect(chart).toBeVisible();
  // "örnek veri" rozeti panel başlığındadır (grafik alanının dışında).
  await expect(win).toContainText("örnek veri");

  // Örnek serisi tiklerle birikir (1.2 sn aralık); çizgiler oluşur.
  await expect(chart).toHaveAttribute("data-perf-points", /^[2-9]$|^\d{2,}$/, { timeout: 15000 });
  await expect(chart.locator("svg path").first()).toBeAttached();
});

test("Monitor başlangıç bölümü web demosunda dürüstçe yok der", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="monitor"]').click();
  const panel = page.locator("[data-startup]");
  await panel.scrollIntoViewIfNeeded();
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("Başlangıç uygulamaları");
  await expect(panel).toContainText("Web demosunda ana bilgisayar başlangıç uygulamaları yoktur");
  await expect(panel.getByRole("button", { name: "Devre dışı bırak" })).toHaveCount(0);
});
