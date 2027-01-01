import { expect, test } from "@playwright/test";

test("Monitor web demosunda ana bilgisayar süreçleri uydurmaz", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="monitor"]').click();
  const panel = page.locator("[data-host-processes]");
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("Web demosunda ana bilgisayar süreç listesi yoktur");
  // Demo ortamında sahte host satırlarına Sonlandır düğmesi sunulmaz.
  await expect(panel.getByRole("button", { name: "Sonlandır" })).toHaveCount(0);
});

test("Monitor performans geçmişi grafiği web demosunda örnek veriyle birikir", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="monitor"]').click();
  const win = page.locator(".os-window").filter({ hasText: "Performans geçmişi" });
  await expect(win).toBeVisible();

  const chart = win.locator("[data-perf-chart]");
  await expect(chart).toBeVisible();
  // "örnek veri" rozeti panel başlığındadır (grafik alanının dışında).
  await expect(win).toContainText("örnek veri");

  // Örnek serisi tiklerle birikir (1.2 sn aralık); çizgiler oluşur.
  await expect(chart).toHaveAttribute("data-perf-points", /^[2-9]$|^\d{2,}$/, { timeout: 15000 });
  await expect(chart.locator("svg path").first()).toBeAttached();
});

test("Monitor süreç araması tabloyu süzer (aksan duyarsız)", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="monitor"]').click();
  const win = page.locator(".os-window").filter({ hasText: "Performans geçmişi" });
  await expect(win).toBeVisible();

  const search = win.locator("[data-proc-search]");
  await expect(search).toBeVisible();
  const rows = win.locator("tbody tr");
  const total = await rows.count();
  expect(total).toBeGreaterThan(1);

  // Eşleşmeyen sorgu: boş durum satırı görünür.
  await search.fill("zzzz-yok-boyle-bir-surec");
  await expect(win).toContainText("Eşleşen süreç yok");

  // Aksansız yazım da eşleşir: "yoneticisi" → Görev Yöneticisi satırı.
  await search.fill("yoneticisi");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Yöneticisi");

  // Temizleyince tablo geri gelir.
  await search.fill("");
  await expect(rows).toHaveCount(total);
});

test("Monitor başlangıç bölümü web demosunda dürüstçe yok der", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="monitor"]').click();
  const panel = page.locator("[data-startup]");
  await panel.scrollIntoViewIfNeeded();
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("Başlangıç uygulamaları");
  await expect(panel).toContainText("Web demosunda ana bilgisayar başlangıç uygulamaları yoktur");
  await expect(panel.getByRole("button", { name: "Devre dışı bırak" })).toHaveCount(0);
});

test("Monitor sütun başlıkları süreci sıralar (PID/CPU, yön çevirme)", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="monitor"]').click();
  const win = page.locator(".os-window").filter({ hasText: "Performans geçmişi" });
  await expect(win).toBeVisible();

  const rows = win.locator("table").first().locator("tbody tr");
  await expect(rows.first()).toBeVisible();
  const col = (idx: number) =>
    rows.evaluateAll((trs, i) => trs.map((tr) => tr.querySelectorAll("td")[i]?.textContent?.trim() ?? ""), idx);

  // Varsayılan görünüm PID artan sıradadır.
  const pidsAsc = (await col(0)).map(Number);
  expect(pidsAsc.length).toBeGreaterThan(1);
  expect(pidsAsc).toEqual([...pidsAsc].sort((a, b) => a - b));

  // CPU başlığı: azalan sıralar (en yüksek üstte), aria-sort işaretlenir.
  await win.getByTestId("proc-sort-cpu").click();
  await expect(win.locator("th[aria-sort='descending']")).toHaveCount(1);
  const cpusDesc = (await col(3)).map((s) => parseFloat(s));
  expect(cpusDesc.every((v, i) => i === 0 || cpusDesc[i - 1] >= v)).toBeTruthy();

  // Aynı başlık ikinci tıklamada yönü çevirir: CPU artan.
  await win.getByTestId("proc-sort-cpu").click();
  await expect(win.locator("th[aria-sort='ascending']")).toHaveCount(1);
  const cpusAsc = (await col(3)).map((s) => parseFloat(s));
  expect(cpusAsc.every((v, i) => i === 0 || cpusAsc[i - 1] <= v)).toBeTruthy();

  // PID başlığı artan sıralamaya geri döner.
  await win.getByTestId("proc-sort-pid").click();
  const pids = (await col(0)).map(Number);
  expect(pids).toEqual([...pids].sort((a, b) => a - b));
});
