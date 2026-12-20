import { expect, test } from "@playwright/test";

test("desktop icon sort and auto-arrange preferences survive reload", async ({ page }) => {
  await page.goto("./");
  await page.locator(".desktop").click({ button: "right", position: { x: 520, y: 420 } });
  const menu = page.locator(".context-popup");
  await menu.getByRole("button", { name: "Sıralama ölçütü" }).click();
  await menu.getByRole("menuitemcheckbox", { name: "Simgeleri otomatik düzenle" }).click();
  await expect(page.locator(".desktop-icons")).toHaveAttribute("data-auto-arrange", "off");
  await menu.getByRole("button", { name: "Ada göre" }).click();
  await expect(page.locator(".desktop-icons")).toHaveAttribute("data-sort", "name");

  await page.reload();
  await expect(page.locator(".desktop-icons")).toHaveAttribute("data-auto-arrange", "off");
  await expect(page.locator(".desktop-icons")).toHaveAttribute("data-sort", "name");
});
