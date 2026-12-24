import { test, expect } from "@playwright/test";
import sharp from "sharp";

test.skip(process.env.TEST_AUTH !== "1", "Needs a local PostgreSQL instance");
test.use({ trace: "off" });
test("create from guest, persist, open day one, filter and protect cover", async ({
  page,
  request,
  baseURL,
}) => {
  await page.goto("/trips");
  await page.getByRole("link", { name: "Create Trip" }).click();
  await page.getByRole("button", { name: "Create UserID" }).click();
  await page.getByRole("link", { name: "Continue to Create Trip" }).click();
  await expect(page).toHaveURL(/trips\/new/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("link", { name: "Back to trips" }).click();
  await page.getByRole("link", { name: "New Trip" }).click();
  expect((await (await page.request.get("/api/trips")).json()).trips).toEqual(
    [],
  );
  const city = page.getByRole("combobox", { name: "City", exact: true });
  await expect(page.getByRole("button", { name: "Done" })).toHaveCount(0);
  const today = await page.evaluate(() =>
    new Date().toLocaleDateString("sv-SE"),
  );
  await expect(page.getByLabel("Start date")).toHaveAttribute("value", today);
  await expect(page.getByLabel("End date")).toHaveAttribute("value", today);
  const cover = page.getByLabel("Cover emoji or capital letter");
  await cover.fill("b");
  await expect(page).toHaveURL(/trips\/[a-f0-9-]{36}/);
  await expect(cover).toHaveValue("B");
  await page.reload();
  await expect(cover).toHaveValue("B");
  const [picker] = await Promise.all([
    page.waitForEvent("filechooser"),
    cover.dblclick(),
  ]);
  await picker.setFiles({
    name: "cover.png",
    mimeType: "image/png",
    buffer: await sharp({
      create: { width: 50, height: 20, channels: 3, background: "green" },
    })
      .png()
      .toBuffer(),
  });
  await expect(page.getByAltText("Trip cover")).toBeVisible();
  await expect(page.getByText("Saving…")).toHaveCount(0);
  await page.reload();
  await expect(page.getByAltText("Trip cover")).toBeVisible();
  await page.getByRole("button", { name: "View all" }).click();
  await expect(
    page.getByRole("dialog", { name: "Cover gallery" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close gallery" }).click();
  await cover.hover();
  await page.getByRole("button", { name: "Remove photo" }).click();
  await expect(page.getByAltText("Trip cover")).toHaveCount(0);
  await city.first().fill("Osaka");
  await page
    .getByRole("option", { name: /^Osaka/ })
    .first()
    .click();
  await page.getByRole("button", { name: "+ Add city", exact: true }).click();
  await city.last().fill("Seoul");
  await page
    .getByRole("option", { name: /^Seoul/ })
    .first()
    .click();
  await page.getByLabel("Start date").click();
  await page.getByRole("button", { name: "Choose month and year" }).click();
  await page.getByLabel("Year", { exact: true }).fill("2090");
  await page.getByRole("button", { name: "April", exact: true }).click();
  await page.getByRole("button", { name: "2090-04-02", exact: true }).click();
  await page.getByLabel("End date").click();
  await page.getByRole("button", { name: "2090-04-04", exact: true }).click();
  const days = page
    .getByRole("group", { name: "Trip days" })
    .getByRole("button");
  await expect(days).toHaveCount(3);
  await days.last().click();
  await expect(days.last()).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("End date").click();
  await page.getByRole("button", { name: "2090-04-03", exact: true }).click();
  await expect(days).toHaveCount(2);
  await cover.fill("🌸");
  await expect(page.getByText("Saving…")).toHaveCount(0);
  await page.reload();
  await expect(days).toHaveCount(2);
  await days.last().click();
  await expect(page).toHaveURL(/date=2090-04-03/);
  await page.reload();
  await expect(days.last()).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("No plans yet")).toBeVisible();
  await page.getByRole("button", { name: "Comments" }).click();
  const desktop = (page.viewportSize()?.width ?? 0) >= 960;
  const panel = page.getByRole(desktop ? "complementary" : "dialog", {
    name: "Comments",
  });
  if (desktop) {
    await expect(panel).toBeVisible();
    await days.first().click();
    await expect(days.first()).toHaveAttribute("aria-pressed", "true");
    await days.last().click();
  }
  await panel.getByLabel("New comment").fill("Visit the park?");
  await panel.getByRole("button", { name: "Post" }).click();
  await expect(panel.getByText("Visit the park?")).toBeVisible();
  const list = panel.locator("[data-comment-list]");
  const box = panel.getByLabel("New comment");
  await expect
    .poll(async () => {
      const a = await list.boundingBox(),
        b = await box.boundingBox();
      return !!a && !!b && a.y + a.height <= b.y;
    })
    .toBe(true);
  await panel.getByText("0 replies", { exact: false }).click();
  await panel.getByLabel("Reply", { exact: true }).fill("Before lunch");
  await panel.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(panel.getByText("Before lunch")).toBeVisible();
  await panel.getByRole("button", { name: "Delete reply" }).click();
  await expect(panel.getByText("Before lunch")).toHaveCount(0);
  await expect(panel.getByText("0 replies", { exact: false })).toBeVisible();
  await panel
    .getByRole("article")
    .getByRole("button", { name: "Unresolved", exact: true })
    .click();
  await expect(panel.getByText("No unresolved comments.")).toBeVisible();
  await panel.getByRole("button", { name: "Resolved", exact: true }).click();
  await expect(panel.getByText("Visit the park?")).toBeVisible();
  await panel
    .getByRole("article")
    .getByRole("button", { name: "Resolved", exact: true })
    .click();
  await expect(panel.getByText("No resolved comments.")).toBeVisible();
  await panel.getByRole("button", { name: "Unresolved", exact: true }).click();
  await expect(
    panel
      .getByRole("article")
      .getByRole("button", { name: "Unresolved", exact: true }),
  ).toBeVisible();
  await panel
    .getByRole("button", { name: "Delete comment", exact: true })
    .click();
  await expect(panel.getByText("No unresolved comments.")).toBeVisible();
  await panel.getByRole("button", { name: "Close" }).click();
  await expect(days.last()).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("button", { name: "Comments", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("1 night", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /Osaka → Seoul/ }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Back to trips" }).click();
  await expect(page.getByRole("link", { name: /Osaka/ })).toHaveCount(1);
  await page.reload();
  await expect(page.getByRole("link", { name: /Osaka/ })).toHaveCount(1);
  await page.getByLabel("Filter trips").selectOption("1");
  await expect(
    page.getByRole("button", { name: "Clear filter" }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Filter trips")).toHaveValue("1");
  await page.getByRole("button", { name: "Clear filter" }).click();
  await page.getByRole("link", { name: "Me", exact: true }).click();
  await expect(page.getByRole("link", { name: /Osaka/ })).toBeVisible();

  const client = page.context().request;
  const headers = { Origin: baseURL! };
  const { trips } = await (await client.get("/api/trips")).json();
  expect(trips).toHaveLength(1);
  const target = "/api/trips/" + trips[0].id;
  expect((await request.get(target + "/discussion")).status()).toBe(401);
  expect((await request.get(target + "/gallery?photo=unknown")).status()).toBe(
    401,
  );
  expect((await client.get(target + "/gallery?photo=unknown")).status()).toBe(
    404,
  );
  expect(trips[0]).toMatchObject({
    emoji: "🌸",
    timeZone: "Asia/Tokyo",
    destinations: [
      {
        cityId: 1853909,
        countryCode: "JP",
        latitude: expect.any(Number),
        longitude: expect.any(Number),
      },
      { cityId: 1835848, countryCode: "KR", timeZone: "Asia/Seoul" },
    ],
  });
  const fields = {
    destinations: JSON.stringify([
      { cityId: 5419384, countryCode: "US", timeZone: "America/Denver" },
    ]),
    startDate: "2000-01-01",
    endDate: "2000-01-02",
  };
  const image = {
    name: "photo.png",
    mimeType: "image/png",
    buffer: await sharp({
      create: { width: 20, height: 20, channels: 3, background: "red" },
    })
      .png()
      .toBuffer(),
  };
  expect(
    (
      await client.post("/api/trips", {
        headers,
        multipart: { ...fields, endDate: "1999-01-01" },
      })
    ).status(),
  ).toBe(422);
  const saved = await client.post("/api/trips", {
    headers,
    multipart: { ...fields, image },
  });
  expect(saved.status()).toBe(201);
  const path = "/api/trips/" + (await saved.json()).id;
  expect((await client.get(path + "/cover")).headers()["content-type"]).toBe(
    "image/webp",
  );
  expect((await request.get(path + "/cover")).status()).toBe(401);
  await page.goto("/trips");
  await expect(page.getByRole("heading", { name: "Past Trips" })).toBeVisible();
  await expect(page.getByText("Completed")).toBeVisible();
  expect(
    (
      await client.patch(path, {
        headers,
        multipart: { ...fields, keepImage: "1" },
      })
    ).status(),
  ).toBe(200);
  expect((await client.get(path + "/cover")).status()).toBe(200);
  expect(
    (await request.delete(path, { headers, data: { delete: true } })).status(),
  ).toBe(401);
  await page.goto(path.replace("/api", ""));
  await page.getByLabel("Trip options").click();
  await page.getByRole("button", { name: "Delete trip" }).click();
  await expect(page).toHaveURL(/\/trips$/);
  expect((await client.get(path)).status()).toBe(404);
  expect((await client.get(path + "/cover")).status()).toBe(404);
});

test("member gallery, selected-day filter and read-only header", async ({
  page,
}) => {
  const id = "10000000-0000-4000-8000-000000000099";
  const path = "/api/trips/" + id;
  const photo = await sharp({
    create: { width: 60, height: 40, channels: 3, background: "teal" },
  })
    .png()
    .toBuffer();
  await page.route("**" + path + "/gallery?*", (route) =>
    route.fulfill({ contentType: "image/png", body: photo }),
  );
  await page.route("**" + path, (route) =>
    route.fulfill({
      json: {
        id,
        owned: false,
        travelers: ["Test traveler"],
        city: "Chicago",
        country: "United States",
        timeZone: "America/Chicago",
        startDate: "2026-12-24",
        endDate: "2026-12-26",
        emoji: "C",
        hasImage: false,
        gallery: ["one", "two"],
        tracks: [
          {
            id: "cruise",
            date: "2026-12-24",
            time: "10:30",
            kind: "activity",
            title: "Architecture cruise",
            status: "booked",
          },
          {
            id: "lunch",
            date: "2026-12-24",
            time: "12:30",
            kind: "restaurant",
            title: "Lunch",
            status: "pending",
          },
        ],
      },
    }),
  );
  await page.goto("/trips/" + id + "?date=2026-12-24&range=3");
  await expect(page.getByRole("heading", { name: "Chicago" })).toBeAttached();
  await expect(page.getByLabel("Start date")).toHaveCount(0);
  await expect(page.getByLabel("Upload cover photo")).toHaveCount(0);
  await page.getByRole("button", { name: "View all" }).click();
  const gallery = page.getByRole("dialog", { name: "Cover gallery" });
  await expect(gallery.getByText("1 / 3")).toBeVisible();
  await gallery.getByRole("button", { name: "Next photo" }).click();
  await expect(gallery.getByAltText("Trip photo 1")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(gallery.getByText("3 / 3")).toBeVisible();
  await gallery.getByRole("button", { name: "Close gallery" }).click();
  await expect(page.getByText("Lunch")).toBeVisible();
  await page.getByLabel("Filter by booking status").selectOption("booked");
  await expect(page.getByText("Architecture cruise")).toBeVisible();
  await expect(page.getByText("Lunch")).toHaveCount(0);
  await page
    .getByRole("group", { name: "Trip days" })
    .getByRole("button")
    .last()
    .click();
  await expect(page).toHaveURL(/date=2026-12-26&range=3/);
  await expect(
    page.getByRole("link", { name: "Back to trips" }),
  ).toHaveAttribute("href", "/trips?range=3");
  expect(
    await page.evaluate(() => document.body.scrollWidth <= innerWidth),
  ).toBe(true);
});
