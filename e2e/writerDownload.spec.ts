import { expect, test } from "@playwright/test";

/* Yazar: belge tarayıcı dosya indirmesi olarak dışa aktarılır. */

test("Yazar belgeyi dosya olarak indirir (ad + içerik doğru)", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="writer"]').click();
  const win = page.locator('[data-window-id^="writer-"]').first();
  await expect(win).toBeVisible();

  await win.locator("textarea").fill("merhaba indirme testi");

  const downloadPromise = page.waitForEvent("download");
  await win.getByTestId("writer-download").click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("yeni-dokuman.md");

  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk as Buffer);
  expect(Buffer.concat(chunks).toString("utf-8")).toBe("merhaba indirme testi");
});
