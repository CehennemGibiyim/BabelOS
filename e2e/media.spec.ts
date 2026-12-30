import { expect, test } from "@playwright/test";

/* Medya Merkezi: örnek galeri + görüntüleyici, demo ses üretimi + oynatma. */

test("galeri örnek resimleri yükler, görüntüleyici gezinir", async ({ page }) => {
  await page.goto("./");
  await page.locator(".launcher-button").click();
  await page.locator(".launcher-search input").fill("Medya");
  await page.locator(".launcher-app").first().click();

  const win = page.getByRole("dialog", { name: "Medya" }).first();
  await expect(win).toBeVisible();
  await win.scrollIntoViewIfNeeded();

  // Örnek galeri fs'e yazılır ve görünür (3 örnek SVG).
  const gallery = page.getByTestId("media-gallery");
  await expect(gallery.locator("button")).toHaveCount(3, { timeout: 10000 });
  await expect(page.getByTestId("media-current")).toBeVisible();
  await expect(page.getByTestId("media-name")).toHaveText("babel-logo.svg");

  // Gezinti: ileri → ikinci resim.
  await page.getByTestId("media-viewer").getByRole("button", { name: "Sonraki" }).click();
  await expect(page.getByTestId("media-name")).toHaveText("geometri.svg");

  // Galeriden doğrudan seçim.
  await gallery.locator("button").nth(2).click();
  await expect(page.getByTestId("media-name")).toHaveText("ufuk.svg");
});

test("slayt gösterisi görüntüleri otomatik gezdirir ve durdurulur", async ({ page }) => {
  await page.goto("./");
  await page.locator(".launcher-button").click();
  await page.locator(".launcher-search input").fill("Medya");
  await page.locator(".launcher-app").first().click();

  const name = page.getByTestId("media-name");
  await expect(name).toHaveText("babel-logo.svg", { timeout: 10000 });

  const show = page.getByTestId("media-slideshow");
  await expect(show).toHaveAttribute("aria-pressed", "false");
  await show.click();
  await expect(show).toHaveAttribute("aria-pressed", "true");

  // 3 saniyelik aralıkla sıradaki görüntü otomatik gelir.
  await expect(name).toHaveText("geometri.svg", { timeout: 8000 });

  // Durdur: görüntü sabitlenir.
  await show.click();
  await expect(show).toHaveAttribute("aria-pressed", "false");
  await page.waitForTimeout(3300);
  await expect(name).toHaveText("geometri.svg");
});

test("demo sesi üretilir ve oynatıcıda çalar", async ({ page }) => {
  await page.goto("./");
  await page.locator(".launcher-button").click();
  await page.locator(".launcher-search input").fill("Medya");
  await page.locator(".launcher-app").first().click();
  const win = page.getByRole("dialog", { name: "Medya" }).first();
  await expect(win).toBeVisible();
  await win.scrollIntoViewIfNeeded();

  await page.getByTestId("media-tab-av").click();
  await page.getByTestId("media-demo").click();

  const audio = page.getByTestId("media-audio-demo-ses.wav");
  await expect(audio).toBeVisible({ timeout: 10000 });

  // Oynatıcı gerçekten çalar: muted autoplay tüm tarayıcılarda izinli;
  // paused=false + currentTime ilerlemesi decode/zinciri kanıtlar.
  await audio.evaluate((el: HTMLAudioElement) => {
    el.muted = true;
    void el.play().catch(() => undefined);
  });
  await page.waitForFunction(
    (sel) => {
      const a = document.querySelector(sel) as HTMLAudioElement | null;
      return !!a && !a.paused && a.currentTime > 0;
    },
    '[data-testid="media-audio-demo-ses.wav"]',
    { timeout: 8000 },
  );
  await audio.evaluate((el: HTMLAudioElement) => el.pause());

  // Ses listesi bölümü görünür, video bölümü dürüst boş mesajı verir.
  await expect(page.getByTestId("media-audio-list")).toContainText("demo-ses.wav");
  await expect(page.getByTestId("media-video-list")).toContainText("Video dosyası yok");
});
