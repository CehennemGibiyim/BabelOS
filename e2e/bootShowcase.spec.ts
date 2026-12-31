import { expect, test } from "@playwright/test";

/* Açılış vitrini: BIOS satırları ISO sürümünü ve İş 34/35 yeteneklerini
   (nftables 22/445, babeld store-proxy) gösterir; faz bitince dil seçimine
   geçer. Kapı: store.ts `#boot` → bios fazı.
   Yakalama sayfa içinden MutationObserver ile yapılır: satırlar 170ms
   arayla eklenir, "70+ locales" sondan ikinci satırdır ve faz ondan
   ~1,2sn sonra biter; dışarıdan poll bu pencereyi (ağır Firefox
   koşucusunda) kaçırabiliyordu. Gözlemci her DOM değişiminde en uzun
   metni saklar, pencere kaçmaz. */

test("BIOS satırları ISO sürümünü ve yeni ağ yeteneklerini gösterir", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __biosSeen: string; __biosObs?: MutationObserver };
    // Betik belge yaratılışında çalışır: documentElement henüz olmayabilir
    // (Chromium/WebKit'te observe(documentElement) hatası yakalamayı öldürüyordu).
    // Bu yüzden gözlem hedefi document; ayrıca tek seferlik kurulum korumasıyla.
    if (w.__biosObs) return;
    w.__biosSeen = "";
    const collect = () => {
      const t = document.querySelector("div.bg-black.font-mono")?.textContent ?? "";
      if (t.length > w.__biosSeen.length) w.__biosSeen = t;
    };
    w.__biosObs = new MutationObserver(collect);
    w.__biosObs.observe(document, { childList: true, subtree: true, characterData: true });
    collect();
  });
  await page.goto("./#boot");

  // Faz bitince dil seçimi görünür; o ana kadar görülen her BIOS metni saklandı.
  await expect(page.locator('input[placeholder*="search languages"]')).toBeVisible({ timeout: 30000 });

  const captured = await page.evaluate(() => {
    const w = window as unknown as { __biosSeen: string; __biosObs?: MutationObserver };
    w.__biosObs?.disconnect();
    return w.__biosSeen;
  });
  expect(captured).toContain("BabelOS Live ISO 0.12.2");
  expect(captured).toContain("nftables: INPUT deny — allow 22/tcp sshd, 445/tcp smbd");
  expect(captured).toContain("babeld: store-proxy + AI gateway listening");
  expect(captured).toContain("Secure Boot: Babel Kernel Signature — Verified ✓");
  expect(captured).toContain("70+ locales");
  expect(captured).toContain("Booting: /boot/vmlinuz-babel");
});
