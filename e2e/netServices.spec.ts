import { expect, test } from "@playwright/test";

/* Ağ servisleri: Denetim Masası → Ağ'da smbd + sshd kartları (ISO durumu). */

test("Denetim Masası → Ağ: smbd ve sshd servis kartları görünür", async ({ page }) => {
  await page.goto("./");
  await page.locator('.desktop-shortcut[data-app="control"]').click();
  const cp = page.getByRole("dialog", { name: "Denetim Masası" }).first();
  await expect(cp).toBeVisible();

  await cp.getByRole("button", { name: "Ağ", exact: true }).click();
  const services = page.locator("[data-testid='net-services']");
  await expect(services).toBeVisible();

  // Her iki servis: ad + port + ISO'da kurulu rozeti.
  await expect(page.getByTestId("net-service-smbd")).toContainText("445/TCP");
  await expect(page.getByTestId("net-service-sshd")).toContainText("22/TCP");
  await expect(page.getByTestId("net-service-smbd")).toContainText("ISO’da kurulu");
  // Dürüst sınır notu (tarayıcıda köprü yok).
  await expect(services).toContainText("ham TCP soketine erişemez");
});
