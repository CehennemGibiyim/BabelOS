import { expect, test } from "@playwright/test";

/* Kurtarma: geri yükleme noktaları (snapshot → geri yükle) + disk sağlığı.
   Pencereler sırayla açılır/kapatılır — z-index çakışması olmaz. */

test("geri yükleme noktası oluştur, fs değişikliğini geri al", async ({ page }) => {
  await page.goto("./");

  // 1) Dosyalar: kayıt dosyasını oluştur.
  await page.locator('.dock-button[data-app="files"]').click();
  const files = page.getByRole("dialog", { name: "Dosyalar" });
  await files.getByRole("button", { name: "＋ dosya" }).click();
  await files.getByRole("textbox").first().fill("geri-alinacak.txt");
  await files.getByRole("button", { name: "Oluştur" }).click();
  await expect(files.locator('[data-file-row="geri-alinacak.txt"]')).toBeVisible();
  await files.getByRole("button", { name: "Kapat" }).click();

  // 2) Denetim Masası → Kurtarma: dosyalı hali noktaya yaz.
  await page.locator('.desktop-shortcut[data-app="control"]').click();
  const cp = page.getByRole("dialog", { name: "Denetim Masası" }).first();
  await expect(cp).toBeVisible();
  await cp.getByRole("button", { name: "Kurtarma", exact: true }).click();
  await expect(page.getByTestId("recovery-snapshots")).toBeVisible();
  await page.getByTestId("recovery-label").fill("temiz-hal");
  await page.getByTestId("recovery-take").click();
  await expect(page.getByTestId("recovery-list")).toContainText("temiz-hal");
  await cp.getByRole("button", { name: "Kapat" }).click();

  // 3) Dosyalar: dosyayı sil.
  await page.locator('.dock-button[data-app="files"]').click();
  await files.locator('[data-file-row="geri-alinacak.txt"] [title="Sil"]').click();
  await expect(files.locator('[data-file-row="geri-alinacak.txt"]')).toHaveCount(0);
  await files.getByRole("button", { name: "Kapat" }).click();

  // 4) Kurtarma: geri yükle → dosya geri gelir.
  await page.locator('.desktop-shortcut[data-app="control"]').click();
  await cp.getByRole("button", { name: "Kurtarma", exact: true }).click();
  await page.getByTestId("recovery-restore-temiz-hal").click();
  await cp.getByRole("button", { name: "Kapat" }).click();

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
  await expect(
    page.getByTestId("recovery-storage").or(page.getByText("tahmini kullanılamıyor")),
  ).toBeVisible();
  await expect(health).toContainText("smartmontools");
  await expect(health).toContainText("erişemez");
});
