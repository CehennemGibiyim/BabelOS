import { test, expect } from "@playwright/test";

/* Eksik tamamlama turu: ekran görüntüsü (mock onay), bildirim merkezi,
   Denetim Masası Erişilebilirlik/Tarih-Saat, masaüstü Özellikler. */

test.describe("Eksik tamamlama", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "tek tarayıcı");

  test("masaüstü simgeleri pencere yüksekliğine göre yeniden akar", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("./");
    const icons = page.locator(".desktop-icons");
    await expect(icons).toHaveAttribute("data-auto-arrange", "on");
    const rowsAtFullHeight = await icons.evaluate(el => getComputedStyle(el).gridTemplateRows.split(" ").length);
    await page.setViewportSize({ width: 1440, height: 620 });
    await expect.poll(() => icons.evaluate(el => getComputedStyle(el).gridTemplateRows.split(" ").length)).toBeLessThan(rowsAtFullHeight);
    await page.locator(".desktop").click({ button: "right", position: { x: 900, y: 500 } });
    await page.getByRole("button", { name: "Sıralama ölçütü" }).click();
    await page.getByRole("menuitemcheckbox", { name: "Simgeleri otomatik düzenle" }).click();
    await expect(icons).toHaveAttribute("data-auto-arrange", "off");
  });

  test("ekran görüntüsü: Ctrl+Shift+S → diske kaydolur, bildirim merkezinde", async ({ page }) => {
    // getDisplayMedia'yi sahte canvas akışıyla ele al (tarayıcı onayı yok).
    await page.addInitScript(() => {
      const md = navigator.mediaDevices as MediaDevices | undefined;
      Object.defineProperty(navigator, "mediaDevices", {
        configurable: true,
        value: {
          ...(md ?? {}),
          getDisplayMedia: async () => {
            const c = document.createElement("canvas");
            c.width = 64;
            c.height = 48;
            const ctx = c.getContext("2d")!;
            ctx.fillStyle = "#4f46e5";
            ctx.fillRect(0, 0, 64, 48);
            return c.captureStream(10);
          },
        },
      });
    });

    await page.goto("./");
    await page.keyboard.press("Control+Shift+S");
    await expect(page.getByText("Ekran görüntüsü kaydedildi")).toBeVisible({ timeout: 10000 });

    // Dosyalar → Ekran Görüntüleri → PNG kayıtlı, önizleme <img>.
    await page.locator('.dock-button[data-app="files"]').click();
    await expect(page.locator('[data-file-row="Ekran Görüntüleri"]')).toBeVisible();
    await page.locator('[data-file-row="Ekran Görüntüleri"]').dblclick();
    const shot = page.locator('[data-file-row^="ekran-"]');
    await expect(shot.first()).toBeVisible();
    await shot.first().click();
    await expect(page.locator('img[alt^="ekran-"]')).toBeVisible();
    const files = page.getByRole("dialog", { name: "Dosyalar" });
    await files.getByRole("button", { name: "＋ klasör" }).click();
    await files.getByPlaceholder("klasör adı").fill("Bildirim testi");
    await files.getByPlaceholder("klasör adı").press("Enter");
    await expect(page.getByText("Oluşturuldu")).toBeVisible();

    // Bildirim merkezi: tek tek kaldırma ve tümünü temizleme.

    await page.locator("[data-notif-button]").click();
    const center = page.locator("[data-notif-center]");
    await expect(center).toBeVisible();
    await expect(center.locator("[data-notif-item]")).toHaveCount(2);
    await expect(center.locator("[data-notif-item]").first()).toContainText("Oluşturuldu");
    await center.locator("[data-notif-item]").first().getByRole("button", { name: "Bildirimi kaldır" }).click();
    await expect(center.locator("[data-notif-item]")).toHaveCount(1);
    await expect(center.locator("[data-notif-item]").first()).toContainText("Ekran görüntüsü kaydedildi");
    await center.getByRole("button", { name: "Tümünü temizle" }).click();
    await expect(center.locator("[data-notif-item]")).toHaveCount(0);
    await expect(center).toContainText("Bildirim yok");
  });

  test("Denetim Masası: Erişilebilirlik ölçeği ve 24 saat biçimi", async ({ page }) => {
    await page.goto("./");
    await page.getByTitle("Denetim Masası").click();
    const nav = page.locator(".cp-nav");

    // Erişilebilirlik: %125 → document zoom değişir.
    await nav.locator(".cp-nav-item", { hasText: "Erişilebilirlik" }).click();
    const panel = page.locator("[data-a11y-panel]");
    await expect(panel).toBeVisible();
    await panel.getByRole("button", { name: "125%" }).click();
    await expect.poll(() => page.evaluate(() => document.documentElement.style.zoom)).toBe("1.25");
    // Geri al — diğer testler etkilenmesin.
    await panel.getByRole("button", { name: "100%" }).click();
    await expect.poll(() => page.evaluate(() => document.documentElement.style.zoom)).toBe("1");

    // Tarih/Saat: 24h aç/kapa → önizleme AM/PM'e geçer.
    await nav.locator(".cp-nav-item", { hasText: "Tarih ve Saat" }).click();
    const dt = page.locator("[data-datetime-panel]");
    await expect(dt).toBeVisible();
    const preview = dt.locator("[data-clock-preview]");
    const h24 = await preview.textContent();
    await dt.locator('input[type="checkbox"]').click();
    const h12 = await preview.textContent();
    expect(h12).not.toBe(h24);
    // tr "ÖS/ÖN", en "AM/PM" —12 saat belirtisi her dilde görünür.
    expect(h12).toMatch(/AM|PM|ÖS|ÖÖ/);
  });

  test("masaüstü kısayol sağ tık → Özellikler dialogu", async ({ page }) => {
    await page.goto("./");
    const shortcut = page.locator('.desktop-shortcut[data-app="terminal"]');
    await expect(shortcut).toBeVisible();
    await shortcut.click({ button: "right" });
    const menu = page.locator(".context-popup");
    await expect(menu).toBeVisible();
    const propsBtn = menu.locator("[data-menu-props]");
    await expect(propsBtn).toBeVisible();
    await propsBtn.click();
    const props = page.locator("[data-app-props]");
    await expect(props).toBeVisible();
    await expect(props).toContainText("terminal");
    await expect(props).toContainText("Terminal");
    const shortcutName = props.getByRole("textbox", { name: "Kısayol adını değiştir" });
    await shortcutName.fill("Terminal Testi");
    await expect(shortcut).toHaveAttribute("title", "Terminal Testi");
    await shortcutName.fill("");
    await expect(shortcut).toHaveAttribute("title", "Terminal");
    const iconImage = shortcut.locator("img");
    const defaultIcon = await iconImage.getAttribute("src");
    if (!defaultIcon) throw new Error("Shortcut icon has no source");
    const iconChoice = props.getByRole("combobox", { name: "Kısayol simgesi" });
    await iconChoice.selectOption("browser");
    await expect.poll(() => iconImage.getAttribute("src")).not.toBe(defaultIcon);
    await iconChoice.selectOption("terminal");
    await expect(iconImage).toHaveAttribute("src", defaultIcon);
    await props.getByRole("button", { name: "Kapat" }).click();
    await expect(props).toHaveCount(0);
    await shortcut.click({ button: "right" });
    await page.locator("[data-menu-props]").click();
    await page.locator("[data-app-props]").getByRole("button", { name: "Kısayolu masaüstünden kaldır" }).click();
    await expect(shortcut).toHaveCount(0);
    await page.locator('.dock-button[data-app="settings"]').click();
    const settings = page.getByRole("dialog", { name: "Ayarlar" });
    await settings.getByRole("button", { name: /Kişiselleştirme/ }).click();
    await settings.getByRole("switch", { name: "Terminal masaüstünde göster" }).check();
    await expect(shortcut).toBeVisible();
  });

  test("BabelOS logo rotates with a moving inner glint on hover", async ({ page }) => {
    await page.goto("./");
    const brand = page.locator(".brand-button");
    await brand.hover();
    await expect(brand.locator(".icon-babel img")).toHaveCSS("animation-name", "babel-mark-orbit");
    await expect(brand.locator(".icon-babel")).toHaveCSS("overflow", "hidden");
    const glow = await brand.locator(".icon-babel").evaluate(el => getComputedStyle(el, "::after").animationName);
    expect(glow).toBe("babel-inner-glow");
  });

  test("desktop right-click provides icon size, sort and visibility controls", async ({ page }) => {
    await page.goto("./");
    const shortcut = page.locator('.desktop-shortcut[data-app="terminal"]');
    await shortcut.click({ button: "right" });
    const menu = page.locator(".context-popup");
    await menu.getByRole("button", { name: "Görünüm" }).click();
    await menu.getByRole("button", { name: "Büyük simgeler" }).click();
    await expect(page.locator(".desktop-icons")).toHaveAttribute("data-iconsize", "large");
    await menu.getByRole("menuitemcheckbox", { name: "Masaüstü öğelerini göster" }).click();
    await expect(page.locator(".desktop-icons")).toHaveCount(0);
    await menu.getByRole("menuitemcheckbox", { name: "Masaüstü öğelerini göster" }).click();
    await expect(page.locator(".desktop-icons")).toBeVisible();
    await menu.getByRole("button", { name: "Görünüm" }).click();
    await menu.getByRole("button", { name: "Sıralama ölçütü" }).click();
    await menu.getByRole("button", { name: "Ada göre" }).click();
    await expect(page.locator(".desktop-icons")).toHaveAttribute("data-sort", "name");
  });
});
