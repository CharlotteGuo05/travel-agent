import { expect, test } from "@playwright/test";
import { blankTrack } from "../../src/features/trip/track";

test("long timeline survives ticket preview, day changes and disabled blur", async ({
  page,
}) => {
  const day = "2027-01-01",
    next = "2027-01-02";
  const tracks = Array.from({ length: 41 }, (_, i) => ({
    ...blankTrack,
    id: "stop-" + i,
    version: 1,
    title: "Gallery " + i,
    date: i === 40 ? next : day,
    rank: i,
  }));
  await page.route("**/api/trips/demo", (r) =>
    r.fulfill({
      json: {
        id: "demo",
        owned: true,
        city: "",
        country: "",
        destinations: [],
        timeZone: "UTC",
        startDate: day,
        endDate: next,
        travelers: ["A"],
        emoji: "",
        tracks,
      },
    }),
  );
  await page.route("**/tracks/stop-39?preview=1", (r) =>
    r.fulfill({ json: { confirmation: "DEMO-39", files: [] } }),
  );
  await page.goto("/trips/demo?date=" + day);
  const last = page.getByRole("button", {
    name: "View Gallery 39",
    exact: true,
  });
  await expect(last).toBeAttached();
  await last.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const before = await last.boundingBox();
  await page.addStyleTag({
    content:
      "*{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}",
  });
  expect((await last.boundingBox())?.width).toBeCloseTo(before!.width, 0);
  await last.click({ timeout: 5000 });
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("DEMO-39");
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(last).toBeInViewport();
  await page.getByRole("button", { name: /January 2, 2027/ }).click();
  await expect(page.getByText("Gallery 40", { exact: true })).toBeVisible();
  await expect(last).toHaveCount(0);
  await page.getByRole("button", { name: /January 1, 2027/ }).click();
  await expect(last).toBeAttached();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("trip detail retries temporary failures, then supports in-place recovery", async ({
  page,
}) => {
  let calls = 0;
  await page.route("**/api/trips/demo", (r) =>
    ++calls <= 2
      ? r.fulfill({ status: 503, json: {} })
      : r.fulfill({
          json: {
            id: "demo",
            owned: true,
            maintenance: true,
            city: "Denver",
            country: "United States",
            timeZone: "America/Denver",
            startDate: "2027-01-01",
            endDate: "2027-01-02",
            travelers: ["A"],
            tracks: [
              {
                ...blankTrack,
                id: "walk",
                version: 1,
                date: "2027-01-01",
                title: "River walk",
              },
            ],
          },
        }),
  );
  await page.goto("/trips/demo?date=2027-01-01");
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText("River walk", { exact: true })).toBeVisible();
  await expect(page.getByText(/Read-only while/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Add to Itinerary" }),
  ).toHaveCount(0);
  expect(calls).toBe(3);
});
