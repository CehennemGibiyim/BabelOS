import { expect, test } from "@playwright/test";

/* Hava durumu saatlik sıcaklık: Open-Meteo yanıtı taklit edilir;
   çizelge o saatten itibaren 24 saati gösterir. */

const pad2 = (n: number) => String(n).padStart(2, "0");

test("hourly temperatures render next 24 hours", async ({ page }) => {
  const now = new Date();
  const times: string[] = [];
  const temps: number[] = [];
  for (let i = 0; i < 48; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() + i - 5);
    times.push(`${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:00`);
    temps.push(8 + (i % 10));
  }

  await page.route("https://geocoding-api.open-meteo.com/**", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ results: [{ name: "Trabzon", country: "Türkiye", latitude: 41.0, longitude: 39.7 }] }),
    }),
  );
  await page.route("https://api.open-meteo.com/**", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        current: { temperature_2m: 12, relative_humidity_2m: 60, apparent_temperature: 11, weather_code: 2, wind_speed_10m: 9 },
        daily: {
          time: times.filter((_, i) => i % 24 === 0).slice(0, 6),
          weather_code: [2, 2, 2, 2, 2, 2],
          temperature_2m_max: [16, 16, 16, 16, 16, 16],
          temperature_2m_min: [8, 8, 8, 8, 8, 8],
        },
        hourly: { time: times, temperature_2m: temps },
      }),
    }),
  );

  await page.goto("./");
  await page.locator("[data-start-button]").click();
  const core = page.locator("[data-start-menu]");
  await core.getByRole("button", { name: "Tüm uygulamalar" }).click();
  await core.locator('[data-start-app="weather"]').click();
  const win = page.locator('[data-window-id^="weather-"]').first();
  await expect(win).toBeVisible();

  await win.getByRole("button", { name: "Getir" }).click();
  const hourly = win.locator("[data-hourly]");
  await expect(hourly).toBeVisible();
  await expect(hourly.locator("[data-hour]")).toHaveCount(24);
  // İlk çip içinde bulunulan saatin etiketiyle başlar.
  await expect(hourly.locator("[data-hour]").first()).toContainText(`${pad2(now.getHours())}:00`);
});

test("unit toggle converts current, daily and hourly temps to Fahrenheit", async ({ page }) => {
  const now = new Date();
  const times: string[] = [];
  const temps: number[] = [];
  for (let i = 0; i < 48; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() + i - 5);
    times.push(`${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:00`);
    temps.push(8 + (i % 10));
  }

  await page.route("https://geocoding-api.open-meteo.com/**", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ results: [{ name: "Trabzon", country: "Türkiye", latitude: 41.0, longitude: 39.7 }] }),
    }),
  );
  await page.route("https://api.open-meteo.com/**", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        current: { temperature_2m: 12, relative_humidity_2m: 60, apparent_temperature: 11, weather_code: 2, wind_speed_10m: 9 },
        daily: {
          time: times.filter((_, i) => i % 24 === 0).slice(0, 6),
          weather_code: [2, 2, 2, 2, 2, 2],
          temperature_2m_max: [16, 16, 16, 16, 16, 16],
          temperature_2m_min: [8, 8, 8, 8, 8, 8],
        },
        hourly: { time: times, temperature_2m: temps },
      }),
    }),
  );

  await page.goto("./");
  await page.locator("[data-start-button]").click();
  const core = page.locator("[data-start-menu]");
  await core.getByRole("button", { name: "Tüm uygulamalar" }).click();
  await core.locator('[data-start-app="weather"]').click();
  const win = page.locator('[data-window-id^="weather-"]').first();
  await expect(win).toBeVisible();
  await win.getByRole("button", { name: "Getir" }).click();

  const current = win.getByTestId("wx-current");
  await expect(current).toHaveText("12°");
  await expect(win.getByTestId("wx-unit-c")).toHaveAttribute("aria-pressed", "true");

  await win.getByTestId("wx-unit-f").click();
  await expect(win.getByTestId("wx-unit-f")).toHaveAttribute("aria-pressed", "true");
  // 12°C → 54°F; ilk saat çipi 13°C → 55°F; günlük en yüksek 16°C → 61°F
  await expect(current).toHaveText("54°");
  const firstChip = win.locator("[data-hour]").first();
  await expect(firstChip).toContainText("55°");
  await expect(win).toContainText("61°");

  await win.getByTestId("wx-unit-c").click();
  await expect(current).toHaveText("12°");
});
