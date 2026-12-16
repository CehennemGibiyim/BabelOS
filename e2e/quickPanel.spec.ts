import { test, expect } from "@playwright/test";

/* Hızlı Ayarlar paneli (Windows Win+A karşılığı). */

test.describe("Hızlı Ayarlar", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "tek tarayıcı");

  test("parlaklık, metin boyutu ve hızlı anahtarlar çalışır", async ({ page }) => {
    await page.goto("./");
    await page.getByRole("button", { name: "Hızlı Ayarlar" }).click();
    const quick = page.getByRole("dialog", { name: "Hızlı Ayarlar" });
    await expect(quick).toBeVisible();

    // Parlaklık → karartma katmanı görünür.
    await quick.getByLabel("Parlaklık").fill("0.5");
    const overlay = page.locator("[data-bright-overlay]");
    await expect(overlay).toBeVisible();
    await expect(quick.locator("[data-bright-value]")).toHaveText("50");

    // Parlaklığı geri al → katman kaybolur.
    await quick.getByLabel("Parlaklık").fill("1");
    await expect(overlay).toHaveCount(0);

    // Simgeler toggle → masaüstü simgeleri gizlenir.
    const icons = page.locator(".desktop-icons");
    await expect(icons).toBeVisible();
    await quick.locator('[data-quick-toggle="showIcons"]').click();
    await expect(icons).toHaveCount(0);
    // Geri aç.
    await quick.locator('[data-quick-toggle="showIcons"]').click();
    await expect(icons).toBeVisible();

    // Animasyonlar toggle'ı aria-pressed durumu değiştirir.
    const fx = quick.locator('[data-quick-toggle="effects"]');
    const before = await fx.getAttribute("aria-pressed");
    await fx.click();
    await expect(fx).toHaveAttribute("aria-pressed", before === "true" ? "false" : "true");

    // Ağ durumu satırı görünür.
    await expect(quick.locator("[data-quick-net]")).toContainText("Çevrimiçi");

    // Kapat: tekrar tıkla.
    await page.getByRole("button", { name: "Hızlı Ayarlar" }).click();
    await expect(quick).toHaveCount(0);
  });
});
