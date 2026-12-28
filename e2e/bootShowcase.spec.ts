import { expect, test } from "@playwright/test";

/* Açılış vitrini: BIOS satırları ISO sürümünü ve İş 34/35 yeteneklerini
   (nftables 22/445, babeld store-proxy) gösterir; tam ekran ~1 sn duraklar
   ve otomatik dil seçimine geçer. Kapı: store.ts `#boot` → bios fazı. */

test("BIOS satırları ISO sürümünü ve yeni ağ yeteneklerini gösterir", async ({ page }) => {
  await page.goto("./#boot");
  const bios = page.locator("div.bg-black.font-mono");
  // Satırlar 170ms arayla akar; son satır gelene kadar poll ile bekle
  // (yavaş tarayıcıda tek seferlik toContainText faz penceresini kaçırır).
  await expect.poll(async () => (await bios.textContent()) ?? "", { timeout: 15000 }).toContain("70+ locales");
  await expect(bios).toContainText("BabelOS Live ISO 0.12.2");
  await expect(bios).toContainText("nftables: INPUT deny — allow 22/tcp sshd, 445/tcp smbd");
  await expect(bios).toContainText("babeld: store-proxy + AI gateway listening");
  // Duruş penceresi bitti → faz otomatik olarak dil seçimine geçer.
  await expect(page.locator('input[placeholder*="search languages"]')).toBeVisible();
});
