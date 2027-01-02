import { expect, test } from "@playwright/test";

/* Medya Merkezi: örnek galeri + görüntüleyici, demo ses üretimi + oynatma. */

/** Küçük geçerli WAV arabelleği (ikinci kuyruk öğesi için). */
function tinyWav(seconds = 0.6): Buffer {
  const rate = 8000;
  const n = Math.floor(rate * seconds);
  const buf = Buffer.alloc(44 + n * 2);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 440 * i) / rate) * 8000), 44 + i * 2);
  return buf;
}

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

test("birleşik oynatıcı kuyrukta gezdirir ve parça bitince sonrakine geçer", async ({ page }) => {
  await page.goto("./");
  await page.locator(".launcher-button").click();
  await page.locator(".launcher-search input").fill("Medya");
  await page.locator(".launcher-app").first().click();
  await expect(page.getByRole("dialog", { name: "Medya" }).first()).toBeVisible();

  await page.getByTestId("media-tab-av").click();
  await page.getByTestId("media-demo").click();
  await expect(page.getByTestId("media-audio-demo-ses.wav")).toBeVisible({ timeout: 10000 });

  // İkinci kuyruk öğesi: küçük bir WAV dosyası ekle.
  await page.locator('input[type="file"]').setInputFiles({
    name: "ikinci.wav",
    mimeType: "audio/wav",
    buffer: tinyWav(),
  });
  await expect(page.getByTestId("media-audio-ikinci.wav")).toBeVisible({ timeout: 10000 });

  // ▶ düğmesi birleşik oynatıcıyı seçilen parçayla açar.
  const player = page.getByTestId("media-player");
  await page.getByTestId("media-play-demo-ses.wav").click();
  await expect(player).toContainText("demo-ses.wav");
  // Otomatik oynatma yarışı olmasın diye duraklat (kuyruk geçişi düğmelerle sınanır).
  await page.getByTestId("media-player-el").evaluate((el: HTMLMediaElement) => el.pause());

  // Sonraki → ikinci öğe, Önceki → ilk öğe.
  await page.getByTestId("media-player-next").click();
  await expect(player).toContainText("ikinci.wav");
  await page.getByTestId("media-player-prev").click();
  await expect(player).toContainText("demo-ses.wav");

  // Parça bitince (ended) sıradaki öğeye otomatik geçilir:
  // sessiz çal (tüm motorlarda izinli), sonuna sar, geçişi bekle.
  const el = page.getByTestId("media-player-el");
  await el.evaluate((e: HTMLMediaElement) => {
    e.muted = true;
    void e.play().catch(() => undefined);
  });
  await page.waitForFunction(
    (sel) => {
      const a = document.querySelector(sel) as HTMLMediaElement | null;
      return !!a && !a.paused && a.currentTime > 0;
    },
    '[data-testid="media-player-el"]',
    { timeout: 8000 },
  );
  await el.evaluate((e: HTMLMediaElement) => {
    if (Number.isFinite(e.duration) && e.duration > 0) e.currentTime = Math.max(0, e.duration - 0.05);
  });
  await expect(player).toContainText("ikinci.wav", { timeout: 8000 });
});

test("görüntüleyici ok tuşlarıyla gezdirir (düğme odağındayken de)", async ({ page }) => {
  await page.goto("./");
  await page.locator(".launcher-button").click();
  await page.locator(".launcher-search input").fill("Medya");
  await page.locator(".launcher-app").first().click();
  await expect(page.getByRole("dialog", { name: "Medya" }).first()).toBeVisible();

  const name = page.getByTestId("media-name");
  await expect(name).toHaveText("babel-logo.svg", { timeout: 10000 });

  const viewer = page.getByTestId("media-viewer");
  await viewer.focus();
  await page.keyboard.press("ArrowRight");
  await expect(name).toHaveText("geometri.svg");
  await page.keyboard.press("ArrowRight");
  await expect(name).toHaveText("ufuk.svg");
  await page.keyboard.press("ArrowLeft");
  await expect(name).toHaveText("geometri.svg");

  // Odak gezinti düğmelerindeyken de ok tuşları üst işleyiciye ulaşır.
  await viewer.getByRole("button", { name: "Sonraki" }).click();
  await expect(name).toHaveText("ufuk.svg");
  await page.keyboard.press("ArrowLeft");
  await expect(name).toHaveText("geometri.svg");
});

test("karıştırma modu ileri geçişte farklı öğe seçer", async ({ page }) => {
  await page.goto("./");
  await page.locator(".launcher-button").click();
  await page.locator(".launcher-search input").fill("Medya");
  await page.locator(".launcher-app").first().click();
  await expect(page.getByRole("dialog", { name: "Medya" }).first()).toBeVisible();

  await page.getByTestId("media-tab-av").click();
  await page.getByTestId("media-demo").click();
  await expect(page.getByTestId("media-audio-demo-ses.wav")).toBeVisible({ timeout: 10000 });
  await page.locator('input[type="file"]').setInputFiles({
    name: "ikinci.wav",
    mimeType: "audio/wav",
    buffer: tinyWav(),
  });
  await expect(page.getByTestId("media-audio-ikinci.wav")).toBeVisible({ timeout: 10000 });

  const player = page.getByTestId("media-player");
  await page.getByTestId("media-play-demo-ses.wav").click();
  await expect(player).toContainText("demo-ses.wav");
  await page.getByTestId("media-player-el").evaluate((el: HTMLMediaElement) => el.pause());

  // İki öğeli kuyrukta karıştırma her seferinde diğer öğeyi seçer.
  const shuffleBtn = page.getByTestId("media-shuffle");
  await expect(shuffleBtn).toHaveAttribute("aria-pressed", "false");
  await shuffleBtn.click();
  await expect(shuffleBtn).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("media-player-next").click();
  await expect(player).toContainText("ikinci.wav");
  await page.getByTestId("media-player-next").click();
  await expect(player).toContainText("demo-ses.wav");

  // Kapatınca ileri geçiş doğrusal kuyruğa döner.
  await shuffleBtn.click();
  await expect(shuffleBtn).toHaveAttribute("aria-pressed", "false");
  await page.getByTestId("media-player-next").click();
  await expect(player).toContainText("ikinci.wav");
});
