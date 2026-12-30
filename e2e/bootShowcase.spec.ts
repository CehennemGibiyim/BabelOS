import { expect, test } from "@playwright/test";

/* Açılış vitrini: BIOS satırları ISO sürümünü ve İş 34/35 yeteneklerini
   (nftables 22/445, babeld store-proxy) gösterir; tam ekran ~1 sn duraklar
   ve otomatik dil seçimine geçer. Kapı: store.ts `#boot` → bios fazı. */

test("BIOS satırları ISO sürümünü ve yeni ağ yeteneklerini gösterir", async ({ page }) => {
  await page.goto("./#boot");
  const bios = page.locator("div.bg-black.font-mono");
  // Satırlar 170ms arayla akar; BIOS fazı toplam ~4sn sürer ve sonra
  // bileşen unmount olur. Metni poll'un İÇİNDE yakala: ayrı bir
  // textContent() çağrısı faz geçtikten sonra boşuna bekler (timeout).
  // Yakalama asla boşla ezilmez (en uzun metin saklanır) ve iç çağrı
  // kısa tutulur ki yavaş tarayıcıda poll faz penceresini kaçırmasın.
  let captured = "";
  await expect.poll(async () => {
    const t = await bios.first().textContent({ timeout: 300 }).catch(() => null);
    if (t && t.length > captured.length) captured = t;
    return captured;
  }, { timeout: 30000, intervals: [100, 250, 500] }).toContain("70+ locales");
  expect(captured).toContain("BabelOS Live ISO 0.12.2");
  expect(captured).toContain("nftables: INPUT deny — allow 22/tcp sshd, 445/tcp smbd");
  expect(captured).toContain("babeld: store-proxy + AI gateway listening");
  expect(captured).toContain("70+ locales");
  // Duruş penceresi bitti → faz otomatik olarak dil seçimine geçer.
  await expect(page.locator('input[placeholder*="search languages"]')).toBeVisible();
});
