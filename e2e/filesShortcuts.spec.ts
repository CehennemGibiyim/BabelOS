import { test, expect } from "@playwright/test";

/* Dosyalar son rötuşları — Windows Gezgini kısayolları: Ctrl+C/X/V/Z,
   F2, Delete; Ctrl ile çoklu seçim; sürükle-bırak ile taşıma. */

test.describe("Dosyalar kısayollar ve seçim", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "tek tarayıcı");

  async function makeFile(page: import("@playwright/test").Page, name: string) {
    const list = page.locator(".file-list-heading").locator("xpath=ancestor::div[contains(@class,'overflow-y-auto')]");
    await list.click({ position: { x: 40, y: 8 }, button: "right" });
    const menu = page.getByRole("menu", { name: "Dosya menüsü" });
    await menu.getByRole("menuitem", { name: /dosya/ }).click();
    await page.locator('input[placeholder$="adı"], input[placeholder*="ad"]').fill(name);
    await page.getByRole("button", { name: "oluştur" }).click();
  }

  test("Ctrl+C / Ctrl+V kopyalar, Ctrl+Z geri alır, F2 yeniden adlandırır", async ({ page }) => await (async () => {
    await page.goto("./");
    await page.locator('.dock-button[data-app="files"]').click();
    const list = page.locator(".file-list-heading").locator("xpath=ancestor::div[contains(@class,'overflow-y-auto')]");
    await expect(list).toBeVisible();

    await makeFile(page, "klavye.txt");

    // Ctrl+C → Ctrl+V (boş alanda) → kopya oluşur.
    const row = page.locator('[data-file-row="klavye.txt"]');
    await row.click();
    await page.keyboard.press("Control+c");
    await list.click({ position: { x: 40, y: 8 }, button: "right" });
    await page.getByRole("menu", { name: "Dosya menüsü" }).getByRole("menuitem", { name: "Yapıştır" }).click();
    await expect(page.locator('[data-file-row="klavye - kopya.txt"]')).toBeVisible();

    // F2 ile yeniden adlandır (prompt).
    const copy = page.locator('[data-file-row="klavye - kopya.txt"]');
    await copy.click();
    page.once("dialog", (d) => void d.accept("f2-adli.txt"));
    await page.keyboard.press("F2");
    await expect(page.locator('[data-file-row="f2-adli.txt"]')).toBeVisible();

    // Ctrl+Z son silmeyi geri alır: sil → geri al → dosya döner.
    await page.locator('[data-file-row="f2-adli.txt"]').getByRole("button", { name: /^Sil/ }).click();
    await expect(page.locator('[data-file-row="f2-adli.txt"]')).toHaveCount(0);
    await page.keyboard.press("Control+z");
    await expect(page.locator('[data-file-row="f2-adli.txt"]')).toBeVisible();
  })());

  test("Ctrl ile çoklu seçim → toplu silme ve seçim çubuğu", async ({ page }) => {
    await page.goto("./");
    await page.locator('.dock-button[data-app="files"]').click();
    const list = page.locator(".file-list-heading").locator("xpath=ancestor::div[contains(@class,'overflow-y-auto')]");
    await expect(list).toBeVisible();

    await makeFile(page, "coklu-bir.txt");
    await makeFile(page, "coklu-iki.txt");

    await page.locator('[data-file-row="coklu-bir.txt"]').click();
    await page.locator('[data-file-row="coklu-iki.txt"]').click({ modifiers: ["Control"] });
    const bar = page.locator("[data-selection-bar]");
    await expect(bar).toBeVisible();
    await expect(bar).toContainText("2 öğe seçildi");

    // Toplu sil → ikisi de gider, seçim çubuğu kaybolur.
    await bar.getByRole("button", { name: "Sil", exact: true }).click();
    await expect(page.locator('[data-file-row="coklu-bir.txt"]')).toHaveCount(0);
    await expect(page.locator('[data-file-row="coklu-iki.txt"]')).toHaveCount(0);
    await expect(bar).toHaveCount(0);
  });

  test("sürükle-bırak dosyayı klasöre taşır", async ({ page }) => {
    await page.goto("./");
    await page.locator('.dock-button[data-app="files"]').click();
    const list = page.locator(".file-list-heading").locator("xpath=ancestor::div[contains(@class,'overflow-y-auto')]");
    await expect(list).toBeVisible();

    await makeFile(page, "tasinacak.txt");

    // Hedef klasörü boş alandan üret (Yeni klasör):
    await list.click({ position: { x: 40, y: 8 }, button: "right" });
    await page.getByRole("menu", { name: "Dosya menüsü" }).getByRole("menuitem", { name: /klasör/ }).click();
    await page.locator('input[placeholder$="adı"], input[placeholder*="ad"]').fill("bos-klasor");
    await page.getByRole("button", { name: "oluştur" }).click();

    const fileRow = page.locator('[data-file-row="tasinacak.txt"]');
    const dirRow = page.locator('[data-file-row="bos-klasor"]');
    await fileRow.dragTo(dirRow);

    // Kaynak listeden düştü, klasörün içinde.
    await expect(page.locator('[data-file-row="tasinacak.txt"]')).toHaveCount(0);
    await dirRow.dblclick();
    await expect(page.locator('[data-file-row="tasinacak.txt"]')).toBeVisible();
  });

  test("Delete yalnız öndeki Gezgin'de ve görünen seçimde çalışır", async ({ page }) => {
    await page.goto("./");
    await page.locator('.dock-button[data-app="files"]').click();
    const files = page.getByRole("dialog", { name: "Dosyalar" });
    await makeFile(page, "kalmali.txt");
    const row = files.locator('[data-file-row="kalmali.txt"]');

    // Başka pencere öndeyken Delete bu seçime dokunmaz.
    await row.click();
    await page.locator('.dock-button[data-app="monitor"]').click();
    await page.keyboard.press("Delete");
    await page.locator('.dock-button[data-app="files"]').click();
    await expect(row).toBeVisible();

    // Klasör değişince seçim temizlenir; görünmeyen dosya silinmez.
    await row.click();
    await files.getByRole("button", { name: "vfs://" }).click();
    await page.keyboard.press("Delete");
    await files.getByRole("button", { name: "Geri" }).click();
    await expect(row).toBeVisible();
  });

  test("Klasörü sağ tıkla sık kullanılanlara ekle/kaldır; kayıt kalıcıdır", async ({ page }) => {
    await page.goto("./");
    await page.locator('.dock-button[data-app="files"]').click();
    await expect(page.locator('[data-file-row="Belgeler"]')).toBeVisible();

    // Dosya satırına sağ tık → Sık kullanılanlara ekle → kenar çubuğunda görünür.
    await page.locator('[data-file-row="Belgeler"]').click({ button: "right" });
    const menu = page.getByRole("menu", { name: "Dosya menüsü" });
    await expect(menu.locator("[data-toggle-favorite]")).toContainText("Sık kullanılanlara ekle");
    await menu.locator("[data-toggle-favorite]").click();
    const fav = page.locator('[data-favorite-folder="/home/babel/Belgeler"]');
    await expect(fav).toBeVisible();
    await expect(fav).toContainText("Belgeler");

    // Yeniden yüklemede de durur (ayar kalıcı saklanır).
    await page.reload();
    await page.locator('.dock-button[data-app="files"]').click();
    await expect(page.locator('[data-favorite-folder="/home/babel/Belgeler"]')).toBeVisible();

    // Kenar çubuğu favorisine sağ tık → kaldır.
    await page.locator('[data-favorite-folder="/home/babel/Belgeler"]').click({ button: "right" });
    await page.locator("[data-remove-favorite]").click();
    await expect(page.locator('[data-favorite-folder="/home/babel/Belgeler"]')).toHaveCount(0);
  });
});
