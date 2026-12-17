import { expect, test } from "@playwright/test";

/* Sistem Bilgisi "Hakkında" künyesi: gerçek sürüm + donanım bilgisi. */

test("Ayarlar → Hakkında: sürüm ve donanım künyesi görünür", async ({ page }) => {
  await page.goto("./");
  await page.locator(".brand-button").click();
  const settings = page.getByRole("dialog", { name: "Ayarlar" }).first();
  await expect(settings).toBeVisible();

  // Hakkında sekmesi (brand button doğrudan hakkinda'ya açılır).
  const build = page.getByTestId("about-build");
  await expect(build).toBeVisible();
  await expect(build).toContainText(/derleme: web-demo/);

  // Gerçek sürüm — panel başlığı package.json sürümünü yansıtır (0.9.2 değil).
  await expect(settings.getByRole("heading", { name: /BabelOS \d+\.\d+\.\d+ — Nebula/ })).toBeVisible();

  // Donanım künyesi — CPU çekirdek satırı her zaman var (gerçek veri).
  const hw = page.getByTestId("about-hardware");
  await expect(hw).toBeVisible();
  await expect(hw).toContainText(/cpu: \d+ çekirdek/);
  await expect(hw).toContainText(/gpu:/);
});
