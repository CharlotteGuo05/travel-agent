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

test("blank day choices stay local and late forecasts cannot replace another day", async ({
  page,
}, info) => {
  await page.clock.setFixedTime(new Date("2027-01-01T18:00:00Z"));
  const city = {
    city: "Chicago",
    cityId: 1,
    countryCode: "US",
    country: "United States",
    timeZone: "America/Chicago",
  };
  const ny = {
    ...city,
    city: "New York",
    cityId: 2,
    timeZone: "America/New_York",
  };
  const writes: string[] = [];
  page.on("request", (r) => {
    if (r.method() !== "GET" && r.url().includes("/api/trips/"))
      writes.push(r.method());
  });
  await page.route("**/api/trips/demo", (r) =>
    r.fulfill({
      json: {
        id: "demo",
        ...city,
        owned: true,
        destinations: [city, ny],
        startDate: "2027-01-01",
        endDate: "2027-01-03",
        travelers: ["A"],
        tracks: [],
      },
    }),
  );
  let release!: () => void;
  const slow = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/weather?cityId=*", async (r) => {
    const first = r.request().url().endsWith("=1");
    if (first) await slow;
    await r.fulfill({
      json: {
        days: [
          {
            date: first ? "2027-01-01" : "2027-01-02",
            low: 1,
            high: 9,
            periods: [
              {
                label: "Day",
                type: first ? "SNOW" : "CLEAR",
                text: first ? "Snow" : "Clear",
                chance: 10,
              },
            ],
          },
        ],
      },
    });
  });
  await page.goto("/trips/demo?date=2027-01-01");
  const panel = page.getByRole("region", { name: "Weather" });
  await panel.getByText("Show weather").click();
  const pending = page.waitForRequest("**/weather?cityId=1");
  await panel.getByRole("button", { name: "Chicago" }).click();
  await pending;
  await page.getByRole("button", { name: /January 2, 2027/ }).click();
  await expect(panel.getByRole("button", { pressed: true })).toHaveCount(0);
  await panel.getByRole("button", { name: "New York" }).click();
  await expect(panel).toContainText("Clear");
  release();
  await expect(panel).not.toContainText("Snow");
  if (process.env.WEATHER_SCREENSHOTS) {
    await panel.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: "/tmp/weather-" + info.project.name + ".png",
      animations: "disabled",
      scale: "css",
    });
  }
  await page.reload();
  await panel.getByText("Show weather").click();
  await expect(panel.getByRole("button", { pressed: true })).toHaveCount(0);
  expect(writes).toEqual([]);
});
