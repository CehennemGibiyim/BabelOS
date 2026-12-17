import { expect, test } from "@playwright/test";

/* Kurtarma: geri yükleme noktaları (snapshot → geri yükle) + disk sağlığı. */

test("geri yükleme noktası oluştur, fs değişikliğini geri al", async ({ page }) => {
  await page.goto("./");
  await page.locator('.desktop-shortcut[data-app="control"]').click();
  const cp = page.getByRole("dialog", { name: "Denetim Masası" }).first();
  await expect(cp).toBeVisible();

  await cp.getByRole("button", { name: "Kurtarma", exact: true }).click();
  await expect(page.getByTestId("recovery-snapshots")).toBeVisible();

  // Önce fs'e dosya ekle (değişiklik).
  await page.locator('.dock-button[data-app="files"]').click();
  const files = page.getByRole("dialog", { name: "Dosyalar" });
  await files.getByRole("button", { name: "＋ dosya" }).click();
  await files.getByRole("textbox").first().fill("geri-alinacak.txt");
  await files.getByRole("button", { name: "Oluştur" }).click();
  await expect(files.locator('[data-file-row="geri-alinacak.txt"]')).toBeVisible();
  await files.getByRole("button", { name: "Ana dizine git" }).click();

  // Kurtarma → nokta oluştur (dosya olmadan önceki hale).
  await cp.bringToFront();
  await page.getByTestId("recovery-label").fill("temiz-hal");
  await page.getByTestId("recovery-take").click();
  // Not: nokta şu anki fs'i (dosyalı) görüntüler — geri almak için önce
  // dosyayı silelim, sonra noktadan geri yükleyelim: nokta silinmiş hali
  // değil, mevcut hali kaydeder. Bu akışta: sil → geri yükle → geri gelir.
  await expect(page.getByTestId("recovery-list")).toContainText("temiz-hal");

  // Dosyayı sil (Dosyalar'dan).
  await page.locator('.dock-button[data-app="files"]').click();
  await files.locator('[data-file-row="geri-alinacak.txt"] [title="Sil"]').click();
  await expect(files.locator('[data-file-row="geri-alinacak.txt"]')).toHaveCount(0);

  // Geri yükle → dosya geri gelir.
  await cp.bringToFront();
  await page.getByTestId("recovery-restore-temiz-hal").click();
  await page.locator('.dock-button[data-app="files"]').click();
  await expect(files.locator('[data-file-row="geri-alinacak.txt"]')).toBeVisible();
});

test("disk sağlığı: depolama çubuğu ve S.M.A.R.T. dürüst sınırı görünür", async ({ page }) => {
  await page.goto("./");
  await page.locator('.desktop-shortcut[data-app="control"]').click();
  const cp = page.getByRole("dialog", { name: "Denetim Masası" }).first();
  await expect(cp).toBeVisible();

  await cp.getByRole("button", { name: "Kurtarma", exact: true }).click();
  const health = page.getByTestId("recovery-health");
  await expect(health).toBeVisible();
  // Depolama bilgisi (Storage API) ya da dürüst yok mesajı.
  await expect(page.getByTestId("recovery-storage").or(page.getByText("tahmini kullanılamıyor"))).toBeVisible();
  // S.M.A.R.T. dürüst sınırı: ISO + web sandbox notu.
  await expect(health).toContainText("smartmontools");
  await expect(health).toContainText("erişemez");
});
