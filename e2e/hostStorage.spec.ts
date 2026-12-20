import { expect, test } from "@playwright/test";

test("This PC clearly identifies synthetic web-demo drives", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="files"]').click();
  const files = page.locator(".os-window").last();
  await files.getByRole("button", { name: "Bu Bilgisayar" }).click();

  const computer = files.getByRole("region", { name: "Bu Bilgisayar" });
  await expect(computer.getByRole("status")).toContainText("Web demosu");
  for (const letter of ["C:", "D:", "E:"]) await expect(computer).toContainText(letter);
  await expect(computer.locator("[data-drive-type]")).toHaveCount(3);
  await expect(computer).toContainText("gerçek donanım bilgisi değildir");
});
