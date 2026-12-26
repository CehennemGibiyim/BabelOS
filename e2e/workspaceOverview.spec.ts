import { expect, test } from "@playwright/test";

/* Masaüstüne genel bakış: çalışma alanları ölçekli kartlarla gösterilir;
   boş karta tıklamak o masaüstüne, pencere kartına tıklamak pencereye
   geçip odaklanır. */

test.describe("Masaüstüne genel bakış", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "tek tarayıcı");

  test("boş masaüstüne ve pencereye kartlardan geçilir", async ({ page }) => {
    await page.goto("./");

    // Ayarlar → Görünüm → Çalışma Alanları: 2, sonra Dosyalar ws1'de.
    await page.locator('.dock-button[data-app="settings"]').click();
    const settings = page.getByRole("dialog", { name: "Ayarlar" });
    await settings.getByRole("button", { name: /Kişiselleştirme/ }).click();
    await settings.getByRole("button", { name: "2", exact: true }).click();
    await expect(page.locator(".dock-ws")).toBeVisible();
    await page.locator('.dock-button[data-app="files"]').click();
    const files = page.getByRole("dialog", { name: "Dosyalar" });
    await expect(files).toBeVisible();

    // Genel bakışı aç: ws1'de Dosyalar kartı, ws2 boş.
    await page.locator("[data-overview-button]").click();
    const overview = page.locator("[data-workspace-overview]");
    await expect(overview).toBeVisible();
    const card1 = page.locator('[data-ws-card="1"]');
    const card2 = page.locator('[data-ws-card="2"]');
    // Çip aria-label ile bulunur: klon metinleri hasText'i yanıltır.
    const chip = card1.locator('[data-ws-window][title="Dosyalar"]');
    await expect(chip).toHaveCount(1);
    // Canlı küçük resim: pencerenin DOM klonu çipin içinde ölçeklenir.
    await expect(chip.locator("[data-thumb-for]")).toHaveCount(1);
    await expect(chip.locator(".ws-thumb-scale")).toHaveCount(1);
    await expect(card2).toContainText("Boş masaüstü");

    // Boş karta tıkla: ws2'ye geçilir, panel kapanır, Dosyalar gizlenir.
    await card2.locator(".ws-screen").click();
    await expect(overview).toBeHidden();
    await expect(page.locator(".dock-ws-dot.on")).toHaveText("2");
    await expect(files).toBeHidden();

    // Tekrar açıp Dosyalar kartına tıkla: ws1 + odak geri gelir.
    await page.locator("[data-overview-button]").click();
    await expect(overview).toBeVisible();
    await page.locator('[data-ws-card="1"]').locator('[data-ws-window][title="Dosyalar"]').click();
    await expect(overview).toBeHidden();
    await expect(files).toBeVisible();
    await expect(page.locator(".dock-ws-dot.on")).toHaveText("1");

    // Temizlik: Dosyalar'ı kapat, çalışma alanını 1'e geri al.
    await files.getByRole("button", { name: "Kapat" }).click();
    await settings.getByRole("button", { name: "1", exact: true }).click();
    await expect(page.locator(".dock-ws")).toBeHidden();
  });

  test("Super+Tab açar/kapatır; ok tuşları ve Enter ile geçilir", async ({ page }) => {
    await page.goto("./");

    // Aynı kurulum: 2 masaüstü + ws1'de Dosyalar.
    await page.locator('.dock-button[data-app="settings"]').click();
    const settings = page.getByRole("dialog", { name: "Ayarlar" });
    await settings.getByRole("button", { name: /Kişiselleştirme/ }).click();
    await settings.getByRole("button", { name: "2", exact: true }).click();
    await page.locator('.dock-button[data-app="files"]').click();
    const files = page.getByRole("dialog", { name: "Dosyalar" });
    await expect(files).toBeVisible();

    // Super+Tab: panel açılır, odak etkin kartın başlığına geçer.
    const overview = page.locator("[data-workspace-overview]");
    await page.keyboard.press("Meta+Tab");
    await expect(overview).toBeVisible();
    await expect.poll(() => page.evaluate(() => {
      const el = document.activeElement;
      return !!el?.classList.contains("ws-card-head") && !!el.closest('[data-ws-card="1"]');
    })).toBe(true);

    // İki ok aşağı: başlık → Ayarlar çipi → Dosyalar çipi (DOM sırası).
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute("title") ?? null)).toBe("Dosyalar");

    // Enter: panel kapanır, Dosyalar odaklı kalır.
    await page.keyboard.press("Enter");
    await expect(overview).toBeHidden();
    await expect(files).toBeVisible();

    // Super+Tab açıp tekrar kapatır.
    await page.keyboard.press("Meta+Tab");
    await expect(overview).toBeVisible();
    await page.keyboard.press("Meta+Tab");
    await expect(overview).toBeHidden();

    // Temizlik.
    await files.getByRole("button", { name: "Kapat" }).click();
    await settings.getByRole("button", { name: "1", exact: true }).click();
    await expect(page.locator(".dock-ws")).toBeHidden();
  });

  test("pencere çipi başka karta sürüklenince pencere taşınır", async ({ page }) => {
    await page.goto("./");

    await page.locator('.dock-button[data-app="settings"]').click();
    const settings = page.getByRole("dialog", { name: "Ayarlar" });
    await settings.getByRole("button", { name: /Kişiselleştirme/ }).click();
    await settings.getByRole("button", { name: "2", exact: true }).click();
    await page.locator('.dock-button[data-app="files"]').click();
    const files = page.getByRole("dialog", { name: "Dosyalar" });
    await expect(files).toBeVisible();

    await page.locator("[data-overview-button]").click();
    const overview = page.locator("[data-workspace-overview]");
    await expect(overview).toBeVisible();
    const card1 = page.locator('[data-ws-card="1"]');
    const card2 = page.locator('[data-ws-card="2"]');
    const chip = card1.locator('[data-ws-window][title="Dosyalar"]');
    await expect(chip).toHaveCount(1);

    // Dosyalar çipini ws2 kartına sürükle: panel açık kalır, çip taşınır.
    await chip.dragTo(card2.locator(".ws-screen"));
    await expect(overview).toBeVisible();
    await expect(card1.locator('[data-ws-window][title="Dosyalar"]')).toHaveCount(0);
    await expect(card2.locator('[data-ws-window][title="Dosyalar"]')).toHaveCount(1);

    // Kapat: etkin masaüstü hâlâ ws1, Dosyalar gizli; ws2'de görünür.
    await page.keyboard.press("Escape");
    await expect(overview).toBeHidden();
    await expect(files).toBeHidden();
    await page.locator(".dock-ws-dot", { hasText: "2" }).click();
    await expect(files).toBeVisible();

    // Temizlik.
    await files.getByRole("button", { name: "Kapat" }).click();
    await page.locator(".dock-ws-dot", { hasText: "1" }).click();
    await settings.getByRole("button", { name: "1", exact: true }).click();
    await expect(page.locator(".dock-ws")).toBeHidden();
  });
  test("yeni masaüstü düğmesi kart sayısını artırır", async ({ page }) => {
    await page.goto("./");

    // İki masaüstüyle başla (Ayarlar ws1'de kalır).
    await page.locator('.dock-button[data-app="settings"]').click();
    const settings = page.getByRole("dialog", { name: "Ayarlar" });
    await settings.getByRole("button", { name: /Kişiselleştirme/ }).click();
    await settings.getByRole("button", { name: "2", exact: true }).click();
    await expect(page.locator(".dock-ws-dot")).toHaveCount(2);

    // Paneli aç, + düğmesiyle üçüncü masaüstünü ekle: panel açık kalır.
    await page.locator("[data-overview-button]").click();
    const overview = page.locator("[data-workspace-overview]");
    await expect(overview).toBeVisible();
    await page.locator("[data-add-workspace]").click();
    const card3 = page.locator('[data-ws-card="3"]');
    await expect(card3).toBeVisible();
    await expect(card3).toContainText("Boş masaüstü");
    await expect(page.locator(".dock-ws-dot")).toHaveCount(3);
    await expect(overview).toBeVisible();

    // Yeni karta tıklamak o masaüstüne geçer.
    await card3.locator(".ws-screen").click();
    await expect(overview).toBeHidden();
    await expect(page.locator(".dock-ws-dot.on")).toHaveText("3");

    // Temizlik: ws1'e dönüp sayıyı 1'e al.
    await page.locator(".dock-ws-dot", { hasText: "1" }).click();
    await settings.getByRole("button", { name: "1", exact: true }).click();
    await expect(page.locator(".dock-ws")).toBeHidden();
  });

  test("yazarak pencere arama: filtreler, eşleşme yoksa bilgi verir, Enter ilk eşleşmeye gider", async ({ page }) => {
    await page.goto("./");

    // Aynı kurulum: 2 masaüstü; Ayarlar ve Dosyalar ws1'de açık.
    await page.locator('.dock-button[data-app="settings"]').click();
    const settings = page.getByRole("dialog", { name: "Ayarlar" });
    await settings.getByRole("button", { name: /Kişiselleştirme/ }).click();
    await settings.getByRole("button", { name: "2", exact: true }).click();
    await page.locator('.dock-button[data-app="files"]').click();
    const files = page.getByRole("dialog", { name: "Dosyalar" });
    await expect(files).toBeVisible();

    await page.locator("[data-overview-button]").click();
    const overview = page.locator("[data-workspace-overview]");
    await expect(overview).toBeVisible();
    const card1 = page.locator('[data-ws-card="1"]');
    await expect(card1.locator('[data-ws-window][title="Dosyalar"]')).toHaveCount(1);
    await expect(card1.locator('[data-ws-window][title="Ayarlar"]')).toHaveCount(1);

    // Yazmaya başla: odak arama kutusuna geçer, yalnız Dosyalar kalır.
    await page.keyboard.type("dos");
    await expect(page.locator("[data-overview-search]")).toHaveValue("dos");
    await expect(card1.locator('[data-ws-window][title="Dosyalar"]')).toHaveCount(1);
    await expect(card1.locator('[data-ws-window][title="Ayarlar"]')).toHaveCount(0);

    // Eşleşme yok: kartlar gizlenir, bilgi metni görünür.
    await page.locator("[data-overview-search]").fill("zzqq");
    await expect(page.locator("[data-overview-nomatch]")).toBeVisible();
    await expect(page.locator("[data-ws-card]")).toHaveCount(0);

    // Temizleyince her şey geri gelir.
    await page.locator("[data-overview-search]").fill("");
    await expect(card1.locator('[data-ws-window][title="Ayarlar"]')).toHaveCount(1);
    await expect(page.locator("[data-overview-nomatch]")).toHaveCount(0);

    // "ayar" yazıp Enter: panel kapanır, Ayarlar'a gidilir.
    await page.locator("[data-overview-search]").fill("ayar");
    await page.keyboard.press("Enter");
    await expect(overview).toBeHidden();
    await expect(settings).toBeVisible();
    await expect(page.locator(".dock-ws-dot.on")).toHaveText("1");

    // Temizlik: Enter Ayarlar'ı öne getirdi; Dosyalar'ı dock'tan öne alıp kapat.
    await page.locator('.dock-button[data-app="files"]').click();
    await files.getByRole("button", { name: "Kapat" }).click();
    await settings.getByRole("button", { name: "1", exact: true }).click();
    await expect(page.locator(".dock-ws")).toBeHidden();
  });

  test("boş masaüstü panelden kaldırılır, üsttekiler yeniden numaralanır", async ({ page }) => {
    await page.goto("./");

    // 3 masaüstü: Ayarlar ws1'de, Dosyalar ws1'de.
    await page.locator('.dock-button[data-app="settings"]').click();
    const settings = page.getByRole("dialog", { name: "Ayarlar" });
    await settings.getByRole("button", { name: /Kişiselleştirme/ }).click();
    await settings.getByRole("button", { name: "3", exact: true }).click();
    await page.locator('.dock-button[data-app="files"]').click();
    const files = page.getByRole("dialog", { name: "Dosyalar" });
    await expect(files).toBeVisible();

    await page.locator("[data-overview-button]").click();
    const overview = page.locator("[data-workspace-overview]");
    await expect(overview).toBeVisible();
    const card1 = page.locator('[data-ws-card="1"]');
    const card3 = page.locator('[data-ws-card="3"]');
    const chip = card1.locator('[data-ws-window][title="Dosyalar"]');
    await expect(chip).toHaveCount(1);

    // Pencere içeren kartta kaldır düğmesi yok; boş ws2'de var.
    await expect(card1.locator("[data-remove-workspace]")).toHaveCount(0);
    await expect(page.locator('[data-ws-card="2"] [data-remove-workspace]')).toHaveCount(1);

    // Dosyalar'ı ws3'e sürükle, sonra boş ws2'yi kaldır: Dosyalar ws2'ye kayar.
    await chip.dragTo(card3.locator(".ws-screen"));
    await expect(card3.locator('[data-ws-window][title="Dosyalar"]')).toHaveCount(1);
    await page.locator('[data-remove-workspace="2"]').click();
    await expect(page.locator("[data-ws-card]")).toHaveCount(2);
    await expect(page.locator('[data-ws-card="2"] [data-ws-window][title="Dosyalar"]')).toHaveCount(1);
    await expect(page.locator(".dock-ws-dot")).toHaveCount(2);
    // Odak, yerine geçen kartın başlığına taşınır.
    await expect.poll(() => page.evaluate(() => {
      const el = document.activeElement;
      return !!el?.classList.contains("ws-card-head") && !!el.closest('[data-ws-card="2"]');
    })).toBe(true);
    // Karta pencere geldikten sonra kaldır düğmesi kaybolur.
    await expect(page.locator("[data-remove-workspace]")).toHaveCount(0);

    // Temizlik: Dosyalar artık ws2'de; oraya geçip kapat, sayıyı 1'e al.
    await page.keyboard.press("Escape");
    await expect(overview).toBeHidden();
    await page.locator(".dock-ws-dot", { hasText: "2" }).click();
    await expect(files).toBeVisible();
    await files.getByRole("button", { name: "Kapat" }).click();
    await page.locator(".dock-ws-dot", { hasText: "1" }).click();
    await settings.getByRole("button", { name: "1", exact: true }).click();
    await expect(page.locator(".dock-ws")).toBeHidden();
  });

  test("karta çift tıklayarak masaüstü yeniden adlandırılır, dock göstergesinde görünür", async ({ page }) => {
    await page.goto("./");

    // 3 masaüstü kur; Dosyalar ws1'de açık.
    await page.locator('.dock-button[data-app="settings"]').click();
    const settings = page.getByRole("dialog", { name: "Ayarlar" });
    await settings.getByRole("button", { name: /Kişiselleştirme/ }).click();
    await settings.getByRole("button", { name: "3", exact: true }).click();
    await page.locator('.dock-button[data-app="files"]').click();
    const files = page.getByRole("dialog", { name: "Dosyalar" });
    await expect(files).toBeVisible();

    await page.locator("[data-overview-button]").click();
    const overview = page.locator("[data-workspace-overview]");
    await expect(overview).toBeVisible();

    // ws2 kart başlığına çift tıkla: düzenleme girdisi açılır.
    const head2 = page.locator('[data-ws-card="2"] .ws-card-head');
    await head2.dblclick();
    const input = page.locator("[data-rename-workspace]");
    await expect(input).toBeVisible();
    await input.fill("Oyun");
    await page.keyboard.press("Enter");

    // Ad karta ve dock göstergesine yansır; panel açık kalır.
    await expect(page.locator('[data-ws-card="2"] .ws-card-head')).toContainText("Oyun");
    await expect(overview).toBeVisible();
    await expect(page.locator(".dock-ws-dot").nth(1)).toHaveAttribute("aria-label", "Oyun");
    // Adlandırılmış masaüstü dock'ta sayı yerine isim etiketiyle; adsız olanı sayı gösterir.
    await expect(page.locator(".dock-ws-dot").nth(0)).toHaveText("1");
    await expect(page.locator(".dock-ws-dot").nth(1)).toHaveClass(/has-name/);
    await expect(page.locator(".dock-ws-dot").nth(1)).toContainText("Oyun");

    // Temizlik: paneli kapat, Dosyalar'ı kapat, sayıyı 1'e al.
    await page.keyboard.press("Escape");
    await expect(overview).toBeHidden();
    await files.getByRole("button", { name: "Kapat" }).click();
    await settings.getByRole("button", { name: "1", exact: true }).click();
    await expect(page.locator(".dock-ws")).toBeHidden();
  });

});
