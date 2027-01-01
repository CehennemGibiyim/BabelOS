import { expect, test } from "@playwright/test";

/* Babel Zeka: "Yeni konuşma" transkripti karşılamaya döndürür ve
   paylaşılan AI geçmişini temizler. */

test("yeni konuşma sohbeti temizler ve karşılama mesajını geri getirir", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="assistant"]').click();
  const win = page.getByRole("dialog", { name: "Babel Zeka" }).first();
  await expect(win).toBeVisible();

  const input = win.locator("textarea");
  const newChat = win.getByTestId("asst-new-chat");
  await expect(newChat).toBeVisible();

  // Mesaj gönder: kullanıcı baloncuğu görünür, yanıt (yerel motor) gelince meşguliyet biter.
  await input.fill("merhaba test 123");
  await input.press("Enter");
  await expect(win.getByText("merhaba test 123").first()).toBeVisible();
  await expect(newChat).toBeEnabled({ timeout: 20000 });

  // Yeni konuşma: baloncuklar temizlenir, karşılama ve hızlı istekler geri döner.
  await newChat.click();
  await expect(win.getByText("merhaba test 123")).toHaveCount(0);
  await expect(win.getByText(/Babel Zeka/).first()).toBeVisible();
  await expect(input).toHaveValue("");
});
