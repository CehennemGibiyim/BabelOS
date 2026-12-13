import { test, expect } from "@playwright/test";

test("desktop, scene controls and persistence work in the repository subpath", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("./");
  await expect(page.locator(".desktop")).toBeVisible();
  await expect(page.locator(".engine-machine canvas")).toBeVisible();
  await page.getByRole("button", { name: "Sonraki canlı duvar kâğıdı" }).click();
  await page.getByRole("button", { name: "Sonraki canlı duvar kâğıdı" }).click();
  await expect(page.locator(".engine-horizon2027 canvas")).toBeVisible();
  await page.reload();
  await expect(page.locator(".engine-horizon2027 canvas")).toBeVisible();
  expect(errors).toEqual([]);
});

test("local inference is routed to Ollama and streamed response is shown", async ({ page }) => {
  // Network responses are mocked: this validates the browser integration, not an installed model.
  await page.route("http://localhost:11434/api/tags", route => route.fulfill({ json: { models: [] }, headers: { "access-control-allow-origin": "*" } }));
  await page.route("http://localhost:11434/api/chat", async route => {
    expect(route.request().postDataJSON().model).toBe("llama3.2");
    await route.fulfill({ status: 200, contentType: "application/x-ndjson", headers: { "access-control-allow-origin": "*" }, body: '{"message":{"content":"Yerel model test yanıtı"},"done":true}\n' });
  });
  await page.goto("./");
  await page.locator('.dock-button[data-app="settings"]').click();
  await page.getByRole("button", { name: /Ollama \(yerel\)/ }).click();
  await page.getByRole("button", { name: /Bağlantıyı test et/ }).click();
  await expect(page.getByText("Yerel model test yanıtı")).toBeVisible();
});

test("local AI failure is visible instead of a false success", async ({ page }) => {
  await page.route("http://localhost:11434/api/tags", route => route.abort());
  await page.route("http://localhost:11434/api/chat", route => route.fulfill({ status: 404, body: "model not found", headers: { "access-control-allow-origin": "*" } }));
  await page.goto("./");
  await page.locator('.dock-button[data-app="settings"]').click();
  await page.getByRole("button", { name: /Ollama \(yerel\)/ }).click();
  await page.getByRole("button", { name: /Bağlantıyı test et/ }).click();
  await expect(page.locator("pre").filter({ hasText: "Ollama HTTP 404" })).toBeVisible();
});
