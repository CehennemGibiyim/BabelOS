import { expect, test, type Page } from "@playwright/test";

/* Bildirim merkezi: rozet okunmamış sayısını gösterir ve merkez
   açılınca sıfırlanır; sessiz (Rahatsız etmeyin) modda balkon çıkmaz
   ama bildirimler yine kaydedilir ve zil durumu değişir. */

async function createFolder(page: Page, name: string) {
  const files = page.getByRole("dialog", { name: "Dosyalar" });
  await files.getByRole("button", { name: "＋ klasör" }).click();
  await files.getByPlaceholder("klasör adı").fill(name);
  await files.getByPlaceholder("klasör adı").press("Enter");
  await expect(files.locator(`[data-file-row="${name}"]`)).toBeVisible();
}

test("rozet okunmamış sayısını gösterir, merkez açılınca sıfırlanır", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="files"]').click();

  await createFolder(page, "Bildirim testi 1");
  await expect(page.getByText("Oluşturuldu")).toBeVisible();

  // Rozet: 1 okunmamış.
  const bell = page.locator("[data-notif-button]");
  await expect(bell).toHaveAttribute("data-notif-unread", "1");
  await expect(bell.locator(".tray-badge")).toContainText("1");

  // Merkez açılınca okundu işaretlenir; rozet kalkar.
  await bell.click();
  const center = page.locator("[data-notif-center]");
  await expect(center).toBeVisible();
  await expect(center.locator("[data-notif-item]").first()).toHaveAttribute("data-notif-read", "true");
  await expect(bell).toHaveAttribute("data-notif-unread", "0");
  await expect(bell.locator(".tray-badge")).toHaveCount(0);
});

test("sessiz modda balkon çıkmaz, kayıt tutulur ve zil durumu değişir", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="files"]').click();

  // Önce bir bildirim üretip balkonu kapat (sayaç temiz başlasın).
  await createFolder(page, "Bildirim testi 1");
  await expect(page.getByText("Oluşturuldu")).toBeVisible();
  await page.locator(".desktop-notice").first().click();
  await expect(page.locator(".desktop-notice")).toHaveCount(0);

  // Hızlı panelden "Rahatsız etmeyin"i aç.
  await page.locator("[data-quick-button]").click();
  await page.locator('[data-quick-toggle="quietNotifications"]').click();
  await page.keyboard.press("Escape");

  // Sessizde klasör oluşur ama balkon çıkmaz; kayıt yine tutulur.
  await createFolder(page, "Bildirim testi 2");
  await expect(page.locator(".desktop-notice")).toHaveCount(0);
  const bell = page.locator("[data-notif-button]");
  await expect(bell).toHaveAttribute("data-notif-unread", "2");
  await expect(bell.locator(".tray-badge")).toHaveCount(0);
  await expect(bell).toHaveAttribute("aria-label", /Rahatsız etmeyin/);

  // Merkezde iki kayıt da var; açılış okundu işaretler.
  await bell.click();
  const center = page.locator("[data-notif-center]");
  await expect(center.locator("[data-notif-item]")).toHaveCount(2);
  await expect(bell).toHaveAttribute("data-notif-unread", "0");
});
