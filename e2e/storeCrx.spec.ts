import { expect, test } from "@playwright/test";
import JSZip from "jszip";

/* Chrome Web Store indirme zinciri: CRX → .bext dönüşümü → imzalı kurulum
   zinciri → Eklentiler'de görünür. Uç nokta /babelapi/crx-fetch e2e'de
   route ile sahte CRX'e bağlanır (Google'a canlı istek yok — deterministik). */

const EXT_ID = "cjpalhdlnbpafiamejdnhcphjbkeiagm"; // uBlock Origin (mirror satırı)

async function fixtureCrx(): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file(
    "manifest.json",
    JSON.stringify({
      manifest_version: 3,
      name: "Bext Fixture",
      version: "1.0.0",
      description: "CRX zinciri için yerel test uzantısı",
      content_scripts: [{ matches: ["https://example.com/*"], css: [".fixture { outline: 2px solid teal; }"] }],
      background: { service_worker: "bg.js" },
    }),
  );
  const z = await zip.generateAsync({ type: "uint8array" });
  const head = new Uint8Array(12 + 8); // CrX3 + version + headerLen(8)
  head.set([0x43, 0x72, 0x58, 0x33]);
  const view = new DataView(head.buffer);
  view.setUint32(4, 2, true);
  view.setUint32(8, 8, true);
  const out = new Uint8Array(head.length + z.length);
  out.set(head, 0);
  out.set(z, head.length);
  return out;
}

test("Chrome Web Store: CRX indir → dönüştür → kur zinciri", async ({ page }) => {
  const crx = await fixtureCrx();
  await page.route("**/babelapi/crx-fetch*", (route) =>
    route.fulfill({ status: 200, contentType: "application/octet-stream", body: Buffer.from(crx) }),
  );

  await page.goto("./");
  await page.locator('.dock-button[data-app="store"]').click();
  const store = page.getByRole("dialog", { name: "Mağaza" }).first();
  await expect(store).toBeVisible();
  await store.getByRole("tab", { name: "Chrome Web Store" }).click();

  // Dürüst kapsam notu + indirme butonu görünür.
  await expect(store.locator("[data-crx-note]")).toBeVisible();
  const btn = store.locator(`[data-testid="crx-install-${EXT_ID}"]`);
  await expect(btn).toBeVisible();
  await btn.click();

  // Tek başarı bildirimi (installExtension "X kuruldu" yazar).
  await expect(page.getByText("Bext Fixture kuruldu")).toBeVisible({ timeout: 15000 });

  // Kurulum gerçekten zincirden geçti: Eklentiler'de listelenir.
  await page.locator('.dock-button[data-app="extensions"]').click();
  const dialog = page.getByRole("dialog", { name: "Eklentiler" });
  await expect(dialog).toContainText("Bext Fixture");
  await expect(dialog).toContainText("kural · Chrome Web Store");
});

test("Chrome Web Store: uç nokta yoksa dürüst hata bildirimi", async ({ page }) => {
  await page.route("**/babelapi/crx-fetch*", (route) => route.abort());
  await page.goto("./");
  await page.locator('.dock-button[data-app="store"]').click();
  const store = page.getByRole("dialog", { name: "Mağaza" }).first();
  await store.getByRole("tab", { name: "Chrome Web Store" }).click();
  const btn = store.locator(`[data-testid="crx-install-${EXT_ID}"]`);
  await expect(btn).toBeVisible();
  await btn.click();
  await expect(page.getByText("CRX kurulamadı")).toBeVisible({ timeout: 15000 });
});
