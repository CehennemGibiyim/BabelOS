import { expect, test } from "@playwright/test";

/* Hesap Makinesi: tuşlarla dört işlem, yüzde/işaret, klavye girişi. */

test("tuşlarla dört işlem yapılır, yüzde ve işaret çalışır, klavye desteklenir", async ({ page }) => {
  await page.goto("./");
  await page.locator(".launcher-button").click();
  await page.locator(".launcher-search input").fill("Hesap");
  await page.locator(".launcher-app").first().click();
  await expect(page.getByRole("dialog", { name: "Hesap Makinesi" }).first()).toBeVisible();

  const display = page.getByTestId("calc-display");
  const key = (id: string) => page.getByTestId(`calc-key-${id}`);

  // 7 × 8 = 56 (canlı önizleme de görünür)
  await key("7").click();
  await key("times").click();
  await key("8").click();
  await expect(page.getByTestId("calc-preview")).toContainText("56");
  await key("equals").click();
  await expect(display).toHaveText("56");

  // Sıfıra bölme: ifade aynen kalır (sahte sonuç yok)
  await key("clear").click();
  await key("5").click();
  await key("divide").click();
  await key("0").click();
  await key("equals").click();
  await expect(display).toHaveText("5÷0");

  // Yüzde sondaki sayıyı yüze böler, ± işareti çevirir
  await key("clear").click();
  await key("5").click();
  await key("0").click();
  await key("percent").click();
  await expect(display).toHaveText("0,5");
  await key("clear").click();
  await key("4").click();
  await key("negate").click();
  await expect(display).toHaveText("−4");

  // Klavye: son tıklanan düğme odaklıyken yazılanlar üst işleyiciye ulaşır.
  // İşlem önceliği: 2 + 3 × 4 = 14
  await key("clear").click();
  await key("2").click();
  await page.keyboard.press("9");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("+3*4");
  await page.keyboard.press("Enter");
  await expect(display).toHaveText("14");
});
