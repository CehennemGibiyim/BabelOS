import { expect, test } from "@playwright/test";

/* Güvenlik duvarı: Denetim Masası → Güvenlik'te nftables kartı. */

test("Güvenlik kartı: nftables politikası ve portlar görünür", async ({ page }) => {
  await page.goto("./");
  await page.locator('.desktop-shortcut[data-app="control"]').click();
  const cp = page.getByRole("dialog", { name: "Denetim Masası" }).first();
  await expect(cp).toBeVisible();

  await cp.getByRole("button", { name: "Güvenlik", exact: true }).click();
  const fw = page.getByTestId("sec-firewall");
  await expect(fw).toBeVisible();
  await expect(fw).toContainText("nftables");
  await expect(fw).toContainText("INPUT drop");
  await expect(fw).toContainText("22/tcp");
  await expect(fw).toContainText("445/tcp");
  await expect(fw).toContainText("ISO’da etkin");
});
