import { expect, test } from "@playwright/test";

test("ilk açılış sihirbazı kullanıcıyı ve modeli kaydeder, tekrar gösterilmez", async ({ page }) => {
  await page.goto("./#boot");
  const wizard = page.locator("[data-setup-wizard]");
  await page.getByRole("button", { name: /Türkçe/ }).click();
  await expect(wizard).toBeVisible();
  await expect(wizard).toContainText("BabelOS'a hoş geldiniz");

  await wizard.locator("#setup-user").fill("Deniz Yılmaz");
  await wizard.getByRole("button", { name: "Devam et" }).click();
  await expect(wizard).toContainText("Sağlayıcı seçimi");

  await wizard.getByRole("button", { name: /^Ollama/ }).click();
  await wizard.locator("#setup-model").fill("qwen2.5:7b");
  await wizard.getByRole("button", { name: "Devam et" }).click();
  await expect(wizard).toContainText("Deniz Yılmaz");
  await expect(wizard).toContainText("qwen2.5:7b");

  await wizard.getByRole("button", { name: "Kurulumu bitir" }).click();
  await expect(page.getByRole("button", { name: "Oturum aç" })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator("h1")).toContainText("Deniz Yılmaz");

  // Tamamlanma bayrağı kalıcı: ikinci açılışta sihirbaz atlanır.
  // (Yalnız hash değişimi aynı belge içinde kalır; önce boş sayfaya gidilir.)
  await page.goto("about:blank");
  await page.goto("./#boot");
  await page.getByRole("button", { name: /Türkçe/ }).click();
  await expect(page.locator("[data-setup-wizard]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Oturum aç" })).toBeVisible({ timeout: 15_000 });
});
