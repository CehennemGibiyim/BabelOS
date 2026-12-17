import { expect, test } from "@playwright/test";

/* Mağaza katalog proxy'si — OS-COMPARISON'ın son açık maddesi.
   vite dev/preview middleware + ISO babeld aynı semantiği paylaşır. */

test("proxy uç noktası beyaz liste dışına ve http'ye karşı dürüst hata döner", async ({ request }) => {
  // Whitelist dışı host
  const evil = await request.get("/babelapi/store-proxy?url=" + encodeURIComponent("https://evil.example.com/"));
  expect(evil.ok()).toBeTruthy();
  const evilBody = (await evil.json()) as { ok: boolean; error?: string };
  expect(evilBody.ok).toBe(false);
  expect(evilBody.error).toContain("whitelist");

  // http engeli
  const http = await request.get("/babelapi/store-proxy?url=" + encodeURIComponent("http://github.com/"));
  expect((await http.json()).ok).toBe(false);

  // URL yok
  const empty = await request.get("/babelapi/store-proxy");
  expect((await empty.json()).ok).toBe(false);
});

test("proxy whitelist hedefine erişir ve başlık çeker (canlı veri)", async ({ request }) => {
  const res = await request.get("/babelapi/store-proxy?url=" + encodeURIComponent("https://github.com/CehennemGibiyim/BabelOS"));
  expect(res.ok()).toBeTruthy();
  const body = (await res.json()) as { ok: boolean; title?: string; status?: number };
  // github.com bu ortamda erişilebilir → canlı başlık gelir.
  expect(body.ok).toBe(true);
  expect(body.status).toBe(200);
  expect(body.title ?? "").toContain("BabelOS");
});

test("Mağaza → kaynak panelinde proxy durumu görünür", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="store"]').click();
  const store = page.getByRole("dialog", { name: "Mağaza" }).first();
  await expect(store).toBeVisible();

  // Microsoft Store kaynağını aç (kaynak sekmeleri).
  await store.getByRole("tab", { name: "Microsoft Store" }).click();
  const probe = page.getByTestId("store-proxy-probe-ms");
  await expect(probe).toBeVisible();
  await probe.click();

  // Durum rozeti: canlı ya da ayna modu (dürüst fallback — her ikisi de dürüst).
  const status = page.getByTestId("store-proxy-status-ms");
  await expect(status).toBeVisible({ timeout: 15000 });
  await expect(status).toHaveAttribute("data-ok", /^(true|false)$/);
  await expect(page.locator("[data-store-source='ms']")).toContainText("Sunucu proxy’si");
});
