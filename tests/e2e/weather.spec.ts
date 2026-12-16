import { test, expect } from "@playwright/test";
test("Chicago Friday missing from Google falls back, Saturday skips Google and null responses can retry", async ({
  page,
}) => {
  const friday = "2026-12-25",
    saturday = "2026-12-26";
  await page.clock.setFixedTime(new Date("2026-12-16T20:00:00Z"));
  const city = {
    city: "Chicago",
    cityId: 4887398,
    countryCode: "US",
    country: "United States",
    timeZone: "America/Chicago",
  };
  await page.route("**/api/trips/demo", (r) =>
    r.fulfill({
      json: {
        id: "demo",
        ...city,
        owned: true,
        destinations: [city],
        startDate: friday,
        endDate: saturday,
        travelers: ["A"],
        emoji: "",
        tracks: [],
      },
    }),
  );
  let google = 0,
    backup = 0;
  await page.route("**/weather?cityId=*", (r) => {
    if (!r.request().url().includes("provider=open-meteo")) {
      google++;
      return r.fulfill({ json: { days: null } });
    }
    backup++;
    if (backup === 1) return r.fulfill({ status: 503, json: {} });
    return r.fulfill({
      json: {
        days: [friday, saturday].map((date, i) => ({
          date,
          periods: [
            {
              label: "All day",
              text: i ? "Snow" : "Rain",
              type: i ? "SNOW" : "RAIN",
            },
          ],
          low: -5,
          high: 0,
        })),
      },
    });
  });
  await page.goto("/trips/demo?date=" + friday);
  const panel = page.getByRole("region", { name: "Weather" });
  await panel.getByText("Show weather").click();
  await panel.getByText(/Retry/).click();
  await expect(panel).toContainText("Rain");
  await expect(panel).toContainText("Open-Meteo");
  await expect(panel).not.toContainText("% chance");
  await page
    .getByRole("group", { name: "Trip days" })
    .getByRole("button")
    .last()
    .click();
  await expect(panel).toContainText("Snow");
  await panel.getByText("Hide weather").click();
  await panel.getByText("Show weather").click();
  await expect(panel).toContainText("Snow");
  expect(google).toBe(2);
  expect(backup).toBe(3);
});
