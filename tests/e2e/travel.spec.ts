import { test, expect } from "@playwright/test";
import { blankTrack } from "../../src/features/trip/track";
test("compare a Chicago connection, retry and switch modes without editing tracks", async ({
  page,
}) => {
  const date = "2027-01-05";
  const end = Date.parse(date + "T17:30:00-06:00") / 1000;
  const track = {
    ...blankTrack,
    date,
    id: "a",
    version: 1,
    timeZone: "America/Chicago",
    title: "Museum",
    location: "Museum",
    placeId: "museum",
    time: "16:00",
    endTime: "17:30",
    startEpoch: end - 5400,
    endEpoch: end,
  };
  const trip = {
    id: "demo",
    owned: true,
    city: "",
    country: "",
    destinations: [],
    timeZone: track.timeZone,
    startDate: date,
    endDate: "2027-01-06",
    travelers: ["A"],
    emoji: "",
    tracks: [
      track,
      {
        ...track,
        id: "b",
        title: "Dinner",
        location: "Dinner",
        kind: "restaurant",
        placeId: "dinner",
        time: "18:00",
        startEpoch: end + 1800,
        endEpoch: null,
        endTime: "",
      },
    ],
  };
  await page.route("**/api/trips/demo", (r) => r.fulfill({ json: trip }));
  let calls = 0;
  await page.route("**/api/trips/demo/routes", (r) => {
    calls++;
    return r.fulfill({
      json:
        calls === 1
          ? {
              Walk: 4500,
              Transit: 1200,
              Drive: "error",
              issues: { Drive: "API_KEY_SERVICE_BLOCKED" },
            }
          : { Walk: 2100, Transit: 1200, Drive: null },
    });
  });
  await page.goto("/trips/demo?date=" + date);
  const leg = page.getByRole("group", { name: "Travel from Museum to Dinner" });
  await leg.scrollIntoViewIfNeeded();
  await expect(leg.getByText("1 hr 15 min")).toBeVisible();
  const toggle = leg.getByRole("button", { name: /Travel options/ });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  const walk = leg.getByRole("button", { name: /^Walk/ });
  await expect(walk).toHaveAttribute("aria-pressed", "true");
  await expect(walk.locator("svg")).toHaveCount(1);
  await expect(walk).toHaveText("1 hr 15 min");
  await expect(walk.locator("svg.lucide-person-walking")).toHaveCount(1);
  await expect(leg.getByRole("button", { name: /^Transit/ })).toHaveText(
    "20 min",
  );
  await expect(leg.getByRole("button", { name: /Drive/ })).toHaveText("Failed");
  const rows = await leg
    .getByRole("button")
    .evaluateAll((buttons) =>
      buttons.slice(1, 4).map((b) => b.getBoundingClientRect().top),
    );
  expect(rows[0]).toBeLessThan(rows[1]);
  expect(rows[1]).toBeLessThan(rows[2]);
  await leg.getByRole("button", { name: /^Transit/ }).click();
  await expect(page.getByText("10 min to spare")).toBeVisible();
  await expect(
    leg.getByText("Allow Routes API on the server key."),
  ).toBeVisible();
  await leg.getByRole("button", { name: "Retry route" }).click();
  await toggle.click();
  await leg.getByRole("button", { name: /^Walk/ }).click();
  await expect(page.getByText("5 min late")).toBeVisible();
  await expect(
    leg.getByText("Allow Routes API on the server key."),
  ).toHaveCount(0);
  await toggle.click();
  await leg.getByRole("button", { name: /^Transit/ }).click();
  await expect(page.getByText("10 min to spare")).toBeVisible();
  await toggle.click();
  await expect(leg.getByRole("button", { name: /Drive/ })).toBeDisabled();
  expect(calls).toBe(2);
  await page.keyboard.press("Escape");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await page.reload();
  await expect(toggle).toHaveAccessibleName(/Transit 20 min/);
  await leg.scrollIntoViewIfNeeded();
  if (process.env.TIMELINE_SCREENSHOTS)
    await page.locator(".trip-timeline").screenshot({
      path: "/tmp/timeline-" + (await page.evaluate(() => innerWidth)) + ".png",
    });
  await page
    .getByRole("group", { name: "Trip days" })
    .getByRole("button")
    .last()
    .click();
  await expect(leg).toHaveCount(0);
});
