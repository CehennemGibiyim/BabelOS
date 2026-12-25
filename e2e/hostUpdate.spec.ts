import { expect, test } from "@playwright/test";

/* Güncelleme sekmesi: web demosunda ana bilgisayar paket denetimi yoktur —
   zamanlanmış denetimin ISO/systemd timer ile çalıştığı dürüstçe yazılır
   ve elle denetim düğmesi devre dışı kalır. */

test("Güncelleme sekmesi web demosunda ana bilgisayar bölümünü dürüstçe gösterir", async ({ page }) => {
  await page.goto("./");
  await page.locator('[data-app="settings"]').click();
  await page.getByRole("button", { name: /Güncelleştirme ve Güvenlik/ }).first().click();

  const host = page.locator("[data-host-update]");
  await expect(host).toBeVisible();
  await expect(host).toContainText("Web demosunda ana bilgisayar paket denetimi yoktur");
  await expect(host.getByRole("button", { name: "Şimdi denetle" })).toBeDisabled();
  // Sıklık düğmeleri de web demosunda devre dışıdır.
  await expect(host.getByRole("button", { name: "Kapalı", exact: true })).toBeDisabled();
  await expect(host.getByRole("button", { name: "6 saatte bir", exact: true })).toBeDisabled();
  await expect(host.getByRole("button", { name: "Günlük", exact: true })).toBeDisabled();
  await expect(host.getByRole("button", { name: "Haftalık", exact: true })).toBeDisabled();
});
