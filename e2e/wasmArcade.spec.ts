import { expect, test } from "@playwright/test";

/* WASM Arcade: WebAssembly Breakout modülü gerçekten yüklenir ve oyun döngüsü döner. */

test("WASM modülü yüklenir ve oyun döngüsü döner", async ({ page }) => {
  await page.goto("./");
  await page.locator(".launcher-button").click();
  await page.locator(".launcher-search input").fill("WASM");
  await page.locator(".launcher-app").first().click();

  const win = page.getByRole("dialog", { name: "WASM Arcade" }).first();
  await expect(win).toBeVisible();
  await win.scrollIntoViewIfNeeded();

  const wrap = page.locator("[data-wasm-status]");
  // WASM instantiate tamamlanır
  await expect(wrap).toHaveAttribute("data-wasm-status", "ready", { timeout: 15000 });

  // Canvas gerçekten çiziliyor (WASM get() değerleri HUD'a düşüyor)
  await expect(page.getByTestId("wasm-score")).toBeVisible();
  await expect(page.getByTestId("wasm-lives")).toHaveText("♥♥♥");

  // Oyun döngüsü frame artırıyor (rAF → step)
  const f1 = Number(await wrap.getAttribute("data-frame"));
  await page.waitForTimeout(400);
  const f2 = Number(await wrap.getAttribute("data-frame"));
  expect(f2).toBeGreaterThan(f1);

  // Boşluk ile başlat → top hareket eder, paddle ok ile kayar
  await page.keyboard.press("Space");
  await page.waitForTimeout(300);
  const f3 = Number(await wrap.getAttribute("data-frame"));
  expect(f3).toBeGreaterThan(f2);
});

test("WASM bağımsız modül dosyası public'ten servis edilir", async ({ request }) => {
  const res = await request.get("babel-game.wasm");
  expect(res.ok()).toBeTruthy();
  const buf = await res.body();
  // WASM magic: \0asm
  expect(buf.subarray(0, 4).toString("latin1")).toBe("\0asm");
  expect(buf.length).toBeGreaterThan(500);
});
