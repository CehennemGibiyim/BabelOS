import { expect, test } from "@playwright/test";

/* Başlat düğmesi ve Başlat menüsü (İş 39): dock'taki logo düğmesi menüyü
   açar — arama, sabit uygulamalar, tüm uygulamalar, kullanıcı ve güç. */

test("Başlat menüsü: arama → uygulama açılır, güç menüsü görünür", async ({ page }) => {
  await page.goto("./");
  await page.locator("[data-start-button]").click();
  const menu = page.locator("[data-start-menu]");
  await expect(menu).toBeVisible();

  // Sabit uygulamalar ızgarada görünür (pinned: assistant, files, terminal…).
  // Not: alt satırda da bir "Dosyalar" kısayolu var — ızgaraya kısıtla.
  await expect(menu.locator(".start-grid").getByRole("button", { name: "Dosyalar" })).toBeVisible();

  // Arama → Enter ilk sonucu açar (Terminal).
  const search = menu.locator("input");
  await search.fill("Term");
  await search.press("Enter");
  await expect(page.locator(".os-window").filter({ hasText: "Terminal" }).last()).toBeVisible({ timeout: 15000 });

  // Menü kapandı (uygulama açılınca).
  await expect(page.locator("[data-start-menu]")).toHaveCount(0);

  // Yeniden aç → güç menüsü kalemi görünür (tıklamadan bırak).
  await page.locator("[data-start-button]").click();
  await expect(menu).toBeVisible();
  await page.locator("[data-start-power]").click();
  await expect(menu.getByTestId("start-sleep")).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Kapat" })).toBeVisible();

  // Esc menüyü kapatır.
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-start-menu]")).toHaveCount(0);
});

test("Başlat menüsü sabitlenenler ile alfabetik tüm uygulamalar arasında geçiş yapar", async ({ page }) => {
  await page.goto("./");
  await page.locator("[data-start-button]").click();
  const menu = page.locator("[data-start-menu]");
  const grid = menu.locator(".start-grid");
  await expect(grid).toHaveAttribute("data-view", "pinned");
  await menu.getByRole("button", { name: "Tüm uygulamalar" }).click();
  await expect(grid).toHaveAttribute("data-view", "all");
  await expect(grid.getByRole("button", { name: "Ayarlar" })).toBeVisible();
  await menu.getByRole("button", { name: "Sabitlenenlere dön" }).click();
  await expect(grid).toHaveAttribute("data-view", "pinned");
  await expect(grid.getByRole("button", { name: "Dosyalar" })).toBeVisible();
});

test("Babel Çekirdeği ortalanmış cam panel olarak açılır", async ({ page }) => {
  await page.goto("./");
  await page.locator("[data-start-button]").click();
  const menu = page.locator("[data-start-menu]");
  await expect(menu).toBeVisible();
  await expect(menu).toHaveAttribute("data-babel-core", "true");
  await expect(menu.locator(".babel-core-brand b")).toHaveText("BABEL");
  const layout = await menu.evaluate(el => ({ left: el.getBoundingClientRect().left, right: el.getBoundingClientRect().right }));
  const vw = page.viewportSize()?.width ?? 0;
  expect(Math.abs((layout.left + layout.right) / 2 - vw / 2)).toBeLessThan(28);
});

test("Başlat menüsü: dışarı tıklama kapatır, tüm uygulamalar Launcher'ı açar", async ({ page }) => {
  await page.goto("./");
  await page.locator("[data-start-button]").click();
  const menu = page.locator("[data-start-menu]");
  await expect(menu).toBeVisible();

  await menu.getByRole("button", { name: /Uygulamalar/ }).click();
  await expect(page.locator("[data-start-menu]")).toHaveCount(0);
  await expect(page.locator(".app-launcher")).toBeVisible();

  // Esc Launcher'ı kapatır (desktop Escape katmanı), masaüstü geri gelir.
  await page.keyboard.press("Escape");
  await expect(page.locator(".app-launcher")).toHaveCount(0);

  // Başlat menüsü yeniden açılabilir.
  await page.locator("[data-start-button]").click();
  await expect(page.locator("[data-start-menu]")).toBeVisible();
});
test("Başlat menüsü: son kullanılan uygulamalar MRU sırasıyla listelenir, tıklayınca açılır", async ({ page }) => {
  await page.goto("./");

  // Önce Dosyalar'ı açıp kapat, sonra Ayarlar'ı açıp kapat.
  await page.locator('.dock-button[data-app="files"]').click();
  const files = page.getByRole("dialog", { name: "Dosyalar" });
  await expect(files).toBeVisible();
  await files.getByRole("button", { name: "Kapat" }).click();
  await page.locator('.dock-button[data-app="settings"]').click();
  const settings = page.getByRole("dialog", { name: "Ayarlar" });
  await expect(settings).toBeVisible();
  await settings.getByRole("button", { name: "Kapat" }).click();

  // Başlat: bölüm görünür, ilk sırada en son kullanılan (Ayarlar) var.
  await page.locator("[data-start-button]").click();
  const recent = page.locator("[data-start-recent]");
  await expect(recent).toBeVisible();
  await expect(recent.locator("[data-recent-app]").first()).toHaveAttribute("data-recent-app", "settings");
  await expect(recent.locator('[data-recent-app="files"]')).toHaveCount(1);

  // Dosyalar satırına tıkla: menü kapanır, pencere açılır.
  await recent.locator('[data-recent-app="files"]').click();
  await expect(page.locator("[data-start-menu]")).toBeHidden();
  await expect(files).toBeVisible();

  // Temizlik.
  await files.getByRole("button", { name: "Kapat" }).click();
});

test("Başlat: sağ tıkla sabitleme kalıcıdır, kaldırma da öyle", async ({ page }) => {
  await page.goto("./");
  await page.locator("[data-start-button]").click();
  const menu = page.locator("[data-start-menu]");
  await expect(menu).toBeVisible();

  // Tüm uygulamalar: Ayarlar varsayılan sabitlerde yok.
  await menu.getByRole("button", { name: "Tüm uygulamalar" }).click();
  const tile = menu.locator('[data-start-app="settings"]');
  await expect(tile).toBeVisible();
  await tile.click({ button: "right" });
  await expect(menu.locator("[data-start-pin-toggle]")).toContainText("Başlat'a sabitle");
  await menu.locator("[data-start-pin-toggle]").click();

  // Sabitlenenler görünümünde Ayarlar karo olarak belirir.
  await menu.getByRole("button", { name: "Sabitlenenlere dön" }).click();
  await expect(menu.locator('[data-start-app="settings"]')).toBeVisible();

  // Kalıcılık: sayfa yenilenip menü yeniden açılsa da sabitlidir.
  await page.reload();
  await page.locator("[data-start-button]").click();
  const menu2 = page.locator("[data-start-menu]");
  await expect(menu2.locator('[data-start-app="settings"]')).toBeVisible();

  // Sağ tıkla kaldır.
  await menu2.locator('[data-start-app="settings"]').click({ button: "right" });
  await expect(menu2.locator("[data-start-pin-toggle]")).toContainText("Sabitlemeyi kaldır");
  await menu2.locator("[data-start-pin-toggle]").click();
  await expect(menu2.locator('[data-start-app="settings"]')).toHaveCount(0);
});

test("Babel Çekirdeği klavye gezinmesi: ok tuşları, sarma ve Enter", async ({ page }) => {
  await page.goto("./");
  await page.locator("[data-start-button]").click();
  const menu = page.locator("[data-start-menu]");
  await expect(menu).toBeVisible();

  // Temiz bağlam: son kullanılanlar boş, sıra varsayılan sabitliler.
  await page.keyboard.press("ArrowDown");
  await expect(menu.locator('[data-start-app="assistant"]')).toHaveClass(/is-kbd-focus/);
  await page.keyboard.press("ArrowDown");
  await expect(menu.locator('[data-start-app="files"]')).toHaveClass(/is-kbd-focus/);
  await page.keyboard.press("ArrowUp");
  await expect(menu.locator('[data-start-app="assistant"]')).toHaveClass(/is-kbd-focus/);

  // Baştan yukarı sarar: son sabitli (image).
  await page.keyboard.press("ArrowUp");
  await expect(menu.locator('[data-start-app="image"]')).toHaveClass(/is-kbd-focus/);

  // Enter odaklı uygulamayı açar ve paneli kapatır.
  await page.keyboard.press("Enter");
  await expect(page.locator(".os-window", { hasText: "Görüntü Stüdyosu" }).last()).toBeVisible({ timeout: 15000 });
  await expect(menu).toBeHidden();
});

test("Babel Çekirdeği: sabit karolar sürüklenerek sıralanır, sıra kalıcıdır", async ({ page }) => {
  await page.goto("./");
  await page.locator("[data-start-button]").click();
  const menu = page.locator("[data-start-menu]");
  const browser = menu.locator('[data-start-app="browser"]');
  const assistant = menu.locator('[data-start-app="assistant"]');
  await expect(browser).toBeVisible();

  const before = (id: string) => menu.locator(`[data-start-app="${id}"]`).boundingBox();
  const isBefore = async (a: { x: number; y: number }, b: { x: number; y: number }) =>
    a.y < b.y - 4 || (Math.abs(a.y - b.y) <= 4 && a.x < b.x);
  // Panel giriş animasyonu (.18s) sırasında sıralı ölçümler farklı karelere
  // denk gelip kayabilir; yerleşme tamamlanana dek yokla.
  await expect.poll(async () => isBefore((await before("browser"))!, (await before("assistant"))!)).toBe(false);

  // Tarayıcı karosunu Asistan'ın üzerine sürükle: önüne geçer.
  await browser.dragTo(assistant);
  await expect.poll(async () => isBefore((await before("browser"))!, (await before("assistant"))!)).toBe(true);

  // Kalıcılık: yenile + paneli yeniden aç. Animasyon/yerleşme sırasında
  // sıralı ölçümler kayabileceği için yoklayarak doğrula (yukarıdaki gibi).
  await page.keyboard.press("Escape");
  await page.reload();
  await page.locator("[data-start-button]").click();
  const menu2 = page.locator("[data-start-menu]");
  await expect(menu2.locator('[data-start-app="browser"]')).toBeVisible();
  await expect.poll(async () => {
    const b2 = await menu2.locator('[data-start-app="browser"]').boundingBox();
    const a2 = await menu2.locator('[data-start-app="assistant"]').boundingBox();
    return !!b2 && !!a2 && isBefore(b2, a2);
  }, { timeout: 10_000 }).toBe(true);
});

test("Çekirdek karosunu masaüstüne sürüklemek masaüstü simgesi oluşturur", async ({ page }) => {
  await page.goto("./");
  const shortcut = page.locator('.desktop-shortcut[data-app="weather"]');
  await expect(shortcut).toHaveCount(0);

  await page.locator("[data-start-button]").click();
  const menu = page.locator("[data-start-menu]");
  await menu.getByRole("button", { name: "Tüm uygulamalar" }).click();
  const tile = menu.locator('[data-start-app="weather"]');
  await expect(tile).toBeVisible();

  // Karoyu panelin dışına, arka planın sol üst köşesine bırak.
  await tile.dragTo(page.locator(".start-backdrop"), { targetPosition: { x: 32, y: 32 } });
  await expect(shortcut).toBeVisible();
  await expect(menu).toBeHidden();
});

test("Eklenen masaüstü simgesi sağ tıklama menüsünden kaldırılır", async ({ page }) => {
  await page.goto("./");
  const shortcut = page.locator('.desktop-shortcut[data-app="weather"]');
  await expect(shortcut).toHaveCount(0);

  // Çekirdek'ten Hava Durumu'nu masaüstüne sürükle.
  await page.locator("[data-start-button]").click();
  const menu = page.locator("[data-start-menu]");
  await menu.getByRole("button", { name: "Tüm uygulamalar" }).click();
  await menu.locator('[data-start-app="weather"]').dragTo(page.locator(".start-backdrop"), { targetPosition: { x: 32, y: 32 } });
  await expect(shortcut).toBeVisible();

  // Varsayılan simgenin menüsünde kaldır öğesi yoktur.
  await page.locator('.desktop-shortcut[data-app="files"]').click({ button: "right" });
  await expect(page.locator("[data-remove-shortcut]")).toHaveCount(0);
  await page.mouse.click(900, 300);

  // Eklenen simgenin menüsünde vardır; tıklayınca simge kalkar.
  await shortcut.click({ button: "right" });
  await page.locator("[data-remove-shortcut]").click();
  await expect(shortcut).toHaveCount(0);
});

test("Başlat araması: babeld host dosya sonucu rozetle görünür, tıklayınca Dosyalar açılır", async ({ page }) => {
  // Gerçek babeld yok: /babelapi isteği sahte host yanıtıyla karşılanır.
  await page.route("**/babelapi/runtime/files/search*", route => route.fulfill({
    contentType: "application/json",
    body: JSON.stringify({
      source: "host",
      root: "/home/babel",
      items: [{
        name: "proje-raporu.pdf",
        path: "/home/babel/Belgeler/proje-raporu.pdf",
        relative: "Belgeler/proje-raporu.pdf",
        isDir: false,
        size: 2048,
      }],
    }),
  }));
  await page.goto("./");
  await page.locator("[data-start-button]").click();
  const menu = page.locator("[data-start-menu]");
  await expect(menu).toBeVisible();

  await menu.locator("input").fill("proje");
  const row = menu.locator("[data-host-file]");
  await expect(row).toBeVisible({ timeout: 15000 });
  await expect(row).toContainText("proje-raporu.pdf");
  await expect(row).toContainText("Ana bilgisayar");

  await row.click();
  await expect(page.locator(".os-window").filter({ hasText: "Dosyalar" }).last()).toBeVisible({ timeout: 15000 });
  await expect(page.locator("[data-start-menu]")).toHaveCount(0);
});

test("son kullanılan klasör Başlat menüsünde görünür ve hedefi açar", async ({ page }) => {
  await page.goto("./");

  // Dosyalar'da /apps'e git: klasör son kullanılanlara işlenir.
  await page.locator('.dock-button[data-app="files"]').click();
  const files = page.getByRole("dialog", { name: "Dosyalar" });
  await page.keyboard.press("Control+l");
  const address = files.getByRole("textbox", { name: "Konum yolu" });
  await address.fill("/apps");
  await address.press("Enter");
  await expect(files.locator(".file-list-heading")).toHaveAttribute("aria-label", "Klasör: /apps");

  // Başlat menüsü yan sütunu: /apps ögesi görünür.
  await page.locator("[data-start-button]").click();
  const menu = page.locator("[data-start-menu]");
  const recent = menu.locator('[data-start-recent-file="files:recent:/apps"]');
  await expect(recent).toBeVisible();
  await expect(recent).toContainText("apps");

  // Tıklamak menüyü kapatır ve /apps'te ikinci Dosyalar penceresi açar.
  await recent.click();
  await expect(menu).toBeHidden();
  await expect(page.locator('[data-window-id^="files-"]')).toHaveCount(2);
});
