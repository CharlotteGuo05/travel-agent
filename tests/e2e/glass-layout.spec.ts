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
  await page.route("**/api/trips/demo/discussion", (r) =>
    r.fulfill({ json: { threads: [] } }),
  );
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
            title: "Art Institute of Chicago",
            status: "booked",
            version: 1,
            date,
            time: "10:30",
          },
          {
            ...blankTrack,
            id: "walk",
            title: "Lakefront walk",
            date,
            band: "Afternoon",
            estimatedMinutes: 45,
            version: 1,
          },
          {
            ...blankTrack,
            id: "food",
            title: "River North Kitchen",
            kind: "restaurant",
            planningState: "wishlist",
            version: 1,
          },
          {
            ...blankTrack,
            id: "boat",
            title: "Architecture river cruise",
            planningState: "wishlist",
            version: 1,
          },
        ],
      },
    }),
  );
  await page.goto("/trips/demo?date=" + date);
  const map = page.getByRole("region", { name: "Trip map" });
  const weather = page.getByRole("region", { name: "Weather" });
  const nav = page.getByRole("navigation", { name: "Main" });
  const card = page.getByText("Art Institute of Chicago", { exact: true });
  await expect(card).toBeVisible();
  const days = page.getByRole("group", { name: "Trip days" });
  await expect(days).toHaveCSS("box-shadow", "none");
  await expect(days.getByRole("button", { pressed: true })).toHaveCSS(
    "background-color",
    "rgb(185, 223, 255)",
  );
  const first = days.getByRole("button").first();
  await first.press("ArrowRight");
  await expect(days.getByRole("button").nth(1)).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(first).toBeFocused();
  for (const width of [375, 430, 1024, 1440, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(map).toHaveCount(1);
    await page.evaluate(() => window.scrollTo(0, 0));
    const [m, w, n, t] = await Promise.all(
      [map, weather, nav, card].map((el) =>
        el.evaluate((node) => node.getBoundingClientRect().toJSON()),
      ),
    );
    const button = (name: string | RegExp) =>
      page.getByRole("button", { name, exact: true });
    const sheet = button(/Wishlist ·/);
    if (
      process.env.PR19_SCREENSHOTS &&
      test.info().project.name === "desktop"
    ) {
      if (width < 960)
        await days.evaluate((el) => el.scrollIntoView({ block: "start" }));
      await page.screenshot({
        path: "/tmp/p19-" + width + ".png",
        scale: "css",
      });
    }
    if (width >= 960) {
      const wish = await page
        .getByRole("complementary", { name: "Wishlist" })
        .boundingBox();
      expect(wish?.width).toBeCloseTo(w.width, 0);
      expect(wish?.width).toBeCloseTo(m.width, 0);
      expect(wish?.height).toBeCloseTo(m.height, 0);
      expect(wish?.y).toBeLessThan(m.top);
      await button("Comments").click();
      await expect(button("Close")).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(button("Comments")).toBeFocused();
      expect(n.right).toBeLessThan(w.left);
      expect(m.left).toBeGreaterThan(w.right);
      expect(n.height).toBeGreaterThan(n.width);
    } else {
      await sheet.click();
      const add = button("Add to Wishlist");
      await expect(add).toBeVisible();
      if (
        process.env.PR19_SCREENSHOTS &&
        width === 430 &&
        test.info().project.name === "desktop"
      )
        await page.screenshot({ path: "/tmp/p19-sheet.png", scale: "css" });
      await add.focus();
      await page.keyboard.press("Escape");
      await expect(sheet).toBeFocused();
      await expect(add).toBeHidden();
      await sheet.click();
      await button("Hide map").click();
      await expect(add).toBeHidden();
      await button("Show map").click();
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
