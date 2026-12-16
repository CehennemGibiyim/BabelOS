import { test, expect } from "@playwright/test";

/* Dosyalar sağ tık menüsü — Windows Gezgini gibi: Kopyala/Taşı/Yapıştır,
   Yeniden Adlandır, Sil, Özellikler; boş alanda Yeni Klasör/Dosya. */

test.describe("Dosyalar sağ tık menüsü", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "tek tarayıcı");

  test("kopyala → yapıştır, özellikler ve yeniden adlandırma", async ({ page }) => {
    await page.goto("./");
    await page.locator('.dock-button[data-app="files"]').click();
    const list = page.locator(".file-list-heading").locator("xpath=ancestor::div[contains(@class,'overflow-y-auto')]");
    await expect(list).toBeVisible();

    // Boş alanda Yeni Dosya (sağ tık menüsü).
    await list.click({ position: { x: 40, y: 8 }, button: "right" });
    const menu = page.getByRole("menu", { name: "Dosya menüsü" });
    await expect(menu).toBeVisible();
    await menu.getByRole("menuitem", { name: /dosya/ }).click();
    const nameInput = page.locator('input[placeholder$="adı"], input[placeholder*="ad"]');
    await nameInput.fill("sag-tik.txt");
    await page.getByRole("button", { name: "oluştur" }).click();

    // Satıra sağ tık → Kopyala.
    const row = page.locator("div.group", { hasText: "sag-tik.txt" }).first();
    await row.click({ button: "right" });
    await expect(menu).toBeVisible();
    await menu.getByRole("menuitem", { name: "Kopyala", exact: true }).click();

    // Boş alana sağ tık → Yapıştır → kopya oluşur.
    await list.click({ position: { x: 40, y: 8 }, button: "right" });
    await menu.getByRole("menuitem", { name: "Yapıştır", exact: true }).click();
    await expect(page.locator("div.group", { hasText: "sag-tik - kopya.txt" }).first()).toBeVisible();

    // Özellikler künyesi.
    const copyRow = page.locator("div.group", { hasText: "sag-tik - kopya.txt" }).first();
    await copyRow.click({ button: "right" });
    await menu.getByRole("menuitem", { name: "Özellikler" }).click();
    const props = page.locator("[data-file-props]");
    await expect(props).toBeVisible();
    await expect(props).toContainText("sag-tik - kopya.txt");
    await expect(props).toContainText("/home/babel/");
    await props.getByRole("button", { name: "Kapat" }).click();
    await expect(props).toHaveCount(0);

    // Yeniden adlandır (prompt dialege ad yazar).
    page.once("dialog", (d) => void d.accept("yeniden.txt"));
    await copyRow.click({ button: "right" });
    await menu.getByRole("menuitem", { name: "Yeniden adlandır" }).click();
    await expect(page.locator("div.group", { hasText: "yeniden.txt" }).first()).toBeVisible();

    // Sil (kopyayı temizle).
    const renamed = page.locator("div.group", { hasText: "yeniden.txt" }).first();
    await renamed.click({ button: "right" });
    await menu.getByRole("menuitem", { name: "Sil", exact: true }).click();
    await expect(page.locator("div.group", { hasText: "yeniden.txt" })).toHaveCount(0);
  });

  test("taşı: dosya klasöre yapıştırılır", async ({ page }) => {
    await page.goto("./");
    await page.locator('.dock-button[data-app="files"]').click();
    const list = page.locator(".file-list-heading").locator("xpath=ancestor::div[contains(@class,'overflow-y-auto')]");
    await expect(list).toBeVisible();

    // Boş alandan klasör + dosya üret.
    await list.click({ position: { x: 40, y: 8 }, button: "right" });
    const menu = page.getByRole("menu", { name: "Dosya menüsü" });
    await menu.getByRole("menuitem", { name: /klasör/ }).click();
    await page.locator('input[placeholder$="adı"], input[placeholder*="ad"]').fill("hedef");
    await page.getByRole("button", { name: "oluştur" }).click();
    await list.click({ position: { x: 40, y: 8 }, button: "right" });
    await menu.getByRole("menuitem", { name: /dosya/ }).click();
    await page.locator('input[placeholder$="adı"], input[placeholder*="ad"]').fill("tasinan.txt");
    await page.getByRole("button", { name: "oluştur" }).click();

    // Dosyayı Taşı → klasörün üzerine Yapıştır.
    const fileRow = page.locator("div.group", { hasText: "tasinan.txt" }).first();
    await fileRow.click({ button: "right" });
    await menu.getByRole("menuitem", { name: "Taşı", exact: true }).click();
    const dirRow = page.locator("div.group", { hasText: "hedef" }).first();
    await dirRow.click({ button: "right" });
    await menu.getByRole("menuitem", { name: "Yapıştır", exact: true }).click();

    // Klasörün içinde; kaynak listeden düştü.
    await expect(page.locator("div.group", { hasText: "tasinan.txt" })).toHaveCount(0);
    await dirRow.dblclick();
    await expect(page.locator("div.group", { hasText: "tasinan.txt" }).first()).toBeVisible();
  });
});
