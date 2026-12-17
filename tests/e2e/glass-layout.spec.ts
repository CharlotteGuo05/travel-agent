import { expect, test } from "@playwright/test";
import { blankTrack } from "../../src/features/trip/track";

test("one map moves between the itinerary and the desktop rail", async ({
  page,
}) => {
  const date = "2027-01-05";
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
        owned: true,
        ...city,
        destinations: [city],
        startDate: date,
        endDate: "2027-01-07",
        travelers: ["A"],
        emoji: "✈",
        tracks: [
          {
            ...blankTrack,
            id: "stop",
            title: "Museum",
            version: 1,
            date,
            time: "10:30",
          },
        ],
      },
    }),
  );
  await page.goto("/trips/demo?date=" + date);
  const map = page.getByRole("region", { name: "Trip map" });
  const weather = page.getByRole("region", { name: "Weather" });
  const nav = page.getByRole("navigation", { name: "Main" });
  const card = page.getByText("Museum", { exact: true });
  await expect(card).toBeVisible();
  const days = page.getByRole("group", { name: "Trip days" });
  await expect(days).toHaveCSS("box-shadow", "none");
  await expect(days.getByRole("button", { pressed: true })).toHaveCSS(
    "background-color",
    "rgb(185, 223, 255)",
  );
  for (const width of [375, 1440, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(map).toHaveCount(1);
    const [m, w, n, t] = await Promise.all(
      [map, weather, nav, card].map((el) =>
        el.evaluate((node) => node.getBoundingClientRect().toJSON()),
      ),
    );
    if (width >= 960) {
      expect(n.right).toBeLessThan(w.left);
      expect(m.left).toBeGreaterThan(w.right);
      expect(n.height).toBeGreaterThan(n.width);
    } else {
      expect(m.top).toBeGreaterThan(w.bottom);
      expect(t.top).toBeGreaterThan(m.bottom);
      expect(n.width).toBeGreaterThan(n.height);
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  await page.emulateMedia({ forcedColors: "active" });
  await expect(nav.locator(".travel-lens")).toBeHidden();
  await expect(nav.getByRole("link", { name: "Trip" })).toHaveAttribute(
    "aria-current",
    "page",
  );
});
