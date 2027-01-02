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
  await page.keyboard.type("+3*4");
  await page.keyboard.press("Enter");
  await expect(display).toHaveText("14");
});

test("işlem geçmişi şeridi kayıtları listeler, sonucu geri yükler ve temizlenir", async ({ page }) => {
  await page.goto("./");
  await page.locator(".launcher-button").click();
  await page.locator(".launcher-search input").fill("Hesap");
  await page.locator(".launcher-app").first().click();
  await expect(page.getByRole("dialog", { name: "Hesap Makinesi" }).first()).toBeVisible();

  const display = page.getByTestId("calc-display");
  const key = (id: string) => page.getByTestId(`calc-key-${id}`);

  await key("7").click();
  await key("times").click();
  await key("8").click();
  await key("equals").click();
  await expect(page.getByTestId("calc-history-item-0")).toContainText("7×8 = 56");

  await key("2").click();
  await key("plus").click();
  await key("3").click();
  await key("equals").click();
  // En yeni kayıt başta.
  await expect(page.getByTestId("calc-history-item-0")).toContainText("2+3 = 5");
  await expect(page.getByTestId("calc-history-item-1")).toContainText("7×8 = 56");

  // Kayda tıkla: sonuç ekrana döner, işleçle sürebilir.
  await page.getByTestId("calc-history-item-1").click();
  await expect(display).toHaveText("56");
  await key("times").click();
  await key("4").click();
  await key("equals").click();
  await expect(display).toHaveText("224");

  await page.getByTestId("calc-history-clear").click();
  await expect(page.getByTestId("calc-history")).toHaveCount(0);
});

test("geçmiş sayfa yenilemesinden sonra da kalıcıdır", async ({ page }) => {
  await page.goto("./");
  await page.locator(".launcher-button").click();
  await page.locator(".launcher-search input").fill("Hesap");
  await page.locator(".launcher-app").first().click();
  await expect(page.getByRole("dialog", { name: "Hesap Makinesi" }).first()).toBeVisible();

  const key = (id: string) => page.getByTestId(`calc-key-${id}`);
  await key("9").click();
  await key("times").click();
  await key("9").click();
  await key("equals").click();
  await expect(page.getByTestId("calc-history-item-0")).toContainText("9×9 = 81");

  await page.reload();
  await page.locator(".launcher-button").click();
  await page.locator(".launcher-search input").fill("Hesap");
  await page.locator(".launcher-app").first().click();
  await expect(page.getByRole("dialog", { name: "Hesap Makinesi" }).first()).toBeVisible();
  await expect(page.getByTestId("calc-history-item-0")).toContainText("9×9 = 81");
});

test("bellek tuşları: M+ saklar, MR çağırır, MC temizler", async ({ page }) => {
  await page.goto("./");
  await page.locator(".launcher-button").click();
  await page.locator(".launcher-search input").fill("Hesap");
  await page.locator(".launcher-app").first().click();
  await expect(page.getByRole("dialog", { name: "Hesap Makinesi" }).first()).toBeVisible();

  const display = page.getByTestId("calc-display");
  const key = (id: string) => page.getByTestId(`calc-key-${id}`);
  const mem = (id: string) => page.getByTestId(`calc-mem-${id}`);

  // Bellek boşken MC/MR pasif, gösterge yok.
  await expect(mem("recall")).toBeDisabled();
  await expect(page.getByTestId("calc-mem-indicator")).toBeHidden();

  // 5'i belleğe al: gösterge belirir.
  await key("5").click();
  await mem("add").click();
  await expect(page.getByTestId("calc-mem-indicator")).toBeVisible();

  // Temizle sonrası MR belleği geri çağırır; ×2 ile hesap sürer.
  await key("clear").click();
  await mem("recall").click();
  await expect(display).toHaveText("5");
  await key("times").click();
  await key("2").click();
  await key("equals").click();
  await expect(display).toHaveText("10");

  // MC belleği boşaltır: gösterge gider, MR yeniden pasif.
  await mem("clear").click();
  await expect(page.getByTestId("calc-mem-indicator")).toBeHidden();
  await expect(mem("recall")).toBeDisabled();
});
