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

    // Başlangıç /home/babel — köke git (farklı yol) → geçmişe yazılır.
    await files.getByRole("button", { name: "vfs://" }).click();
    const back = files.getByRole("button", { name: "Geri" });
    const fwd = files.getByRole("button", { name: "İleri" });
    await expect(back).toBeEnabled();
    await expect(fwd).toBeDisabled();

    // Geri → ana dize; İleri → köke.
    await back.click();
    await expect(fwd).toBeEnabled();
    await fwd.click();

    // Kökteyiz (hi=1): geri açık, ileri devre dışı.
    await expect(back).toBeEnabled();
    await expect(fwd).toBeDisabled();

    // Ana dize geri (hi=0): ileri açık, geri artık devre dışı.
    await back.click();
    await expect(fwd).toBeEnabled();
    await expect(back).toBeDisabled();
  });

  test("çöp kutusu sayfa yenilenince korunur", async ({ page }) => {
    await page.goto("./");
    await page.locator('.dock-button[data-app="files"]').click();
    const files = page.getByRole("dialog", { name: "Dosyalar" });
    await files.getByRole("button", { name: "＋ dosya" }).click();
    await files.getByRole("textbox").first().fill("kalici-cop.txt");
    await files.getByRole("button", { name: "Oluştur" }).click();
    await files.locator('[data-file-row="kalici-cop.txt"] [title="Sil"]').click();
    await page.reload();
    await page.locator('.dock-button[data-app="files"]').click();
    await files.getByRole("button", { name: "Çöp", exact: true }).click();
    await files.locator("[data-trash-row]", { hasText: "kalici-cop.txt" }).getByRole("button", { name: "Geri yükle" }).click();
    await files.getByRole("button", { name: "Çöp", exact: true }).click();
    await expect(files.locator('[data-file-row="kalici-cop.txt"]')).toBeVisible();
  });
});
