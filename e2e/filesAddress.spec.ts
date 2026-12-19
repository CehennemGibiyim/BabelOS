import { expect, test } from "@playwright/test";

test("File Explorer switches between list and icon views and exposes sort options", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="files"]').click();
  const files = page.getByRole("dialog", { name: "Dosyalar" });
  const sort = files.getByRole("combobox", { name: "Sıralama ölçütü" });
  await sort.selectOption("modified");
  await expect(sort).toHaveValue("modified");
  await files.getByRole("button", { name: "Simge görünümüne geç" }).click();
  await expect(files.locator("[data-file-view]")).toHaveAttribute("data-file-view", "grid");
  await files.getByRole("button", { name: "Liste görünümüne geç" }).click();
  await expect(files.locator("[data-file-view]")).toHaveAttribute("data-file-view", "list");
});

test("File Explorer address bar navigates to a typed virtual folder", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="files"]').click();
  const files = page.getByRole("dialog", { name: "Dosyalar" });
  await page.keyboard.press("Control+l");
  const address = files.getByRole("textbox", { name: "Konum yolu" });
  await expect(address).toBeFocused();
  await address.fill("/apps");
  await address.press("Enter");
  await expect(files.locator(".file-list-heading")).toHaveAttribute("aria-label", "Klasör: /apps");
  await expect(files.getByRole("button", { name: "Geri" })).toBeEnabled();
});
