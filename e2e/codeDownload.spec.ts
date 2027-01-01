import { expect, test } from "@playwright/test";

/* Kod Stüdyosu: kod tarayıcı dosya indirmesi olarak aktarılır. */

test("Kod Stüdyosu kodu dosya olarak indirir (ad + içerik doğru)", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="code"]').click();
  const win = page.locator('[data-window-id^="code-"]').first();
  await expect(win).toBeVisible();

  await win.locator("textarea").first().fill("console.log('indirme testi');");

  const downloadPromise = page.waitForEvent("download");
  await win.getByTestId("code-download").click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("merhaba.js");

  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk as Buffer);
  expect(Buffer.concat(chunks).toString("utf-8")).toBe("console.log('indirme testi');");
});
