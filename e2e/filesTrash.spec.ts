import { test, expect } from "@playwright/test";

/* Gezgini tarzı: çöp kutusu (geri yükle/boşalt) + geri/ileri gezinme. */

test.describe("Dosyalar çöp ve gezinme", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "tek tarayıcı");

  test("silinen öğe çöpe düşer, geri yükle ile geri gelir", async ({ page }) => {
    await page.goto("./");
    await page.locator('.dock-button[data-app="files"]').click();
    const files = page.getByRole("dialog", { name: "Dosyalar" });

    // Boş alandan yeni dosya oluştur → sil → çöpe düşer.
    await files.getByRole("button", { name: "＋ dosya" }).click();
    await files.getByRole("textbox").first().fill("cop-oten.txt");
    await files.getByRole("button", { name: "Oluştur" }).click();
    const row = files.locator('[data-file-row="cop-oten.txt"]');
    await expect(row).toBeVisible();
    await files.locator('[data-file-row="cop-oten.txt"] [aria-label^="Dosya:"]').click();
    // Satır içi sil butonu.
    await files.locator('[data-file-row="cop-oten.txt"] [title="Sil"]').click();
    await expect(row).toHaveCount(0);

    // Çöp görünümüne geç → öğe görünür.
    await files.getByRole("button", { name: "Çöp", exact: true }).click();
    const trashRow = files.locator("[data-trash-row]", { hasText: "cop-oten.txt" });
    await expect(trashRow).toBeVisible();

    // Geri yükle → çöp boşalır, dosya fs'te geri gelir.
    await trashRow.getByRole("button", { name: "Geri yükle" }).click();
    await expect(files.locator("[data-trash-row]")).toHaveCount(0);
    await files.getByRole("button", { name: "Çöp", exact: true }).click();
    await expect(files.locator('[data-file-row="cop-oten.txt"]')).toBeVisible();
  });

  test("geri/ileri butonları gezinme geçmişini yönetir", async ({ page }) => {
    await page.goto("./");
    await page.locator('.dock-button[data-app="files"]').click();
    const files = page.getByRole("dialog", { name: "Dosyalar" });

    // Ana dizine git (kök) → geri → başlangıç yolu.
    await files.getByRole("button", { name: "Ana dizine git" }).click();
    const back = files.getByRole("button", { name: "Geri" });
    await expect(back).toBeEnabled();
    await back.click();
    await expect(files.getByRole("button", { name: "Geri" })).toBeVisible();

    // İleri tekrar köke götürür; geri artık başlangıçta devre dışı.
    const fwd = files.getByRole("button", { name: "İleri" });
    await expect(fwd).toBeEnabled();
    await fwd.click();
    await expect(back).toBeEnabled();
    await back.click();
    await expect(back).toBeDisabled();
  });
});
