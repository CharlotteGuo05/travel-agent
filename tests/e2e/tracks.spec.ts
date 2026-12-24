import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import sharp from "sharp";
import { Client } from "pg";
import {
  digest,
  issueToken,
  encryptID,
} from "../../src/lib/server/credentials";

// Isolate editor fixtures from the rate-limited sign-up tests.
async function fixtureAccounts(count = 2) {
  const { DATABASE_URL, USER_ID_KEY } = parseEnv(
    readFileSync(".env.local", "utf8"),
  );
  if (
    !DATABASE_URL ||
    !/^postgresql:\/\/postgres:[a-f0-9]{64}@127\.0\.0\.1:54329\/postgres$/.test(
      DATABASE_URL,
    ) ||
    !USER_ID_KEY
  )
    throw new Error("Use npm run db:up with a local test database.");
  const db = new Client({ connectionString: DATABASE_URL });
  await db.connect();
  try {
    const accounts = [];
    for (let i = 0; i < count; i++) {
      const userId = issueToken();
      const { rows } = await db.query(
        "insert into travel.users(user_id_hash,user_id_ciphertext) values ($1,$2) returning id",
        [digest(userId), encryptID(userId, Buffer.from(USER_ID_KEY, "hex"))],
      );
      accounts.push({ userId, id: rows[0].id });
    }
    return accounts;
  } finally {
    await db.end();
  }
}
test.skip(process.env.TEST_AUTH !== "1", "Needs local PostgreSQL");
test.use({ trace: "off" });
test("add all types, retry safely, edit and remove a Trip Track", async ({
  page,
  baseURL,
  request,
}) => {
  test.setTimeout(90000);
  const client = page.request,
    headers = { Origin: baseURL! };
  const [owner, other] = await fixtureAccounts();
  expect(
    (
      await client.post("/api/sessions", {
        headers,
        data: { userId: owner.userId },
      })
    ).status(),
  ).toBe(200);
  const created = await client.post("/api/trips", {
    headers,
    multipart: {
      destinations: JSON.stringify([
        { cityId: 5419384, countryCode: "US", timeZone: "America/Denver" },
      ]),
      startDate: "2027-04-01",
      endDate: "2027-04-05",
    },
  });
  const { id } = await created.json();
  const endpoint = "/api/trips/" + id + "/tracks";
  await page.clock.setFixedTime(new Date("2027-04-02T14:00:00Z"));
  let forecasts = 0;
  const routesPath = "/api/trips/" + id + "/routes";
  expect((await request.post(routesPath, { headers, data: {} })).status()).toBe(
    401,
  );
  expect(
    (
      await client.post(routesPath, { headers, data: { from: "not a track" } })
    ).status(),
  ).toBe(400);
  const weatherPath = "/api/trips/" + id + "/weather?cityId=5419384";
  expect((await request.get(weatherPath)).status()).toBe(401);
  expect(
    (await client.get("/api/trips/" + id + "/weather?cityId=1")).status(),
  ).toBe(404);
  let fallbacks = 0;
  await page.route("**/weather?cityId=*", (route) => {
    if (route.request().url().includes("provider=open-meteo")) {
      fallbacks++;
      return route.fulfill({
        json: {
          days: [
            {
              date: "2027-04-04",
              low: -1,
              high: 6,
              periods: [
                { label: "All day", text: "Rain", type: "RAIN", chance: 52 },
              ],
            },
          ],
        },
      });
    }
    forecasts++;
    return route.fulfill({
      json: {
        days: [
          {
            date: "2027-04-02",
            low: -3,
            high: 2,
            periods: [
              { label: "Day", text: "Snow", type: "SNOW", chance: 45 },
              { label: "Night", text: "Cloudy", type: "CLOUDY", chance: 0 },
            ],
          },
          {
            date: "2027-04-03",
            low: 1,
            high: 8,
            periods: [{ label: "Day", text: "Clear", type: "CLEAR" }],
          },
        ],
      },
    });
  });
  await page.goto("/trips/" + id + "?date=2027-04-02");
  await page.getByRole("button", { name: "Show weather" }).click();
  const weather = page.getByRole("region", { name: "Weather" });
  await expect(weather).toContainText("Snow");
  await expect(weather).toContainText("45%");
  await expect(weather.getByText("0%", { exact: true })).toBeVisible();
  await expect(weather).toContainText("L -3° · H 2°C");
  await page.getByRole("button", { name: /April 3, 2027/ }).click();
  await expect(weather).toContainText("Clear");
  await expect(weather).not.toContainText("45%");
  expect(forecasts).toBe(1);
  expect(fallbacks).toBe(0);
  await page.getByRole("button", { name: /April 4, 2027/ }).click();
  await expect(weather).toContainText("Open-Meteo");
  await expect(weather).toContainText("52%");
  expect(fallbacks).toBe(1);
  await page.getByRole("button", { name: /April 2, 2027/ }).click();
  await expect(weather).toContainText("Google Maps");
  await expect(weather).toContainText("Snow");
  await page.getByRole("button", { name: "Hide weather" }).click();
  const dialog = page.getByRole("dialog");
  const field = (name: string) => dialog.getByLabel(name, { exact: true });
  const save = () =>
    dialog.getByRole("button", { name: "Add to Itinerary" }).click();
  const days = (label: string) =>
    dialog.getByRole("group", { name: label, exact: true });
  async function chooseTime(name: string, hour: string) {
    await field(name).click();
    const picker = page.getByRole("dialog", { name, exact: true });
    for (const [group, value] of [
      ["Hour", hour],
      ["Minute", "00"],
    ]) {
      await picker
        .getByRole("group", { name: group })
        .getByRole("button", { name: value, exact: true })
        .click();
    }
    await picker.getByRole("button", { name: "Done" }).click();
    await expect(field(name)).toHaveText(hour + ":00");
  }
  const dateSelected = async (label: string) =>
    expect(
      days(label).getByRole("button", { name: "2027-04-02" }),
    ).toHaveAttribute("aria-pressed", "true");
  await page.route("**/places", (r) => {
    const data = r.request().postDataJSON();
    return r.fulfill({
      json: data.placeId
        ? { timeZone: "America/New_York" }
        : {
            places: [
              {
                id: "test-place",
                name:
                  data.input === "Park" ? "Example Park" : "Example Restaurant",
                area: "Example City",
              },
            ],
          },
    });
  });
  for (const kind of ["Activity", "Restaurant", "Hotel", "Flight"]) {
    await page.getByRole("button", { name: "Add to Itinerary" }).click();
    const click = (name: string) =>
      dialog.getByRole("button", { name, exact: true }).click();
    await click(kind);
    await expect(field("Location")).toBeVisible();
    if (kind === "Flight") {
      await dateSelected("Departure date");
      await click("Continue");
      await field("Flight number").fill("XX101");
      await page.route(
        "**/flights",
        (r) => r.fulfill({ json: { options: [] } }),
        { times: 1 },
      );
      await click("Find flight");
      await expect(dialog.getByText("Failed to import")).toBeVisible();
      await expect(dialog.getByRole("alert")).toContainText("No flight found");
      await click("Try again");
      await page.route("**/flights", (r) => r.fulfill({ status: 504 }), {
        times: 1,
      });
      await click("Find flight");
      await expect(dialog.getByRole("alert")).toContainText("timed out");
      await click("Try again");
      await page.route(
        "**/flights",
        (r) =>
          r.fulfill({
            json: {
              options: [
                {
                  title: "Example Flight",
                  airline: "Example Air",
                  flightNumber: "XX101",
                  departure: "DEN",
                  arrival: "LAX",
                  date: "2027-04-02",
                  endDate: "2027-04-02",
                  time: "11:00",
                  endTime: "12:00",
                  timeZone: "America/Denver",
                  endTimeZone: "America/Los_Angeles",
                },
              ],
            },
          }),
        { times: 1 },
      );
      await click("Find flight");
      await expect(dialog.getByText(/11:00/)).toBeVisible();
      await click("Booked");
      await field("Confirmation number").fill("TEST123");
      await field("Gmail link").fill(
        "https://mail.google.com/mail/u/0/#inbox/EXAMPLE12345",
      );
      await field("Deep link").fill("https://example.org/booking");
      await dialog.locator("input[type=file]").setInputFiles({
        name: "test.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("%PDF-1.4 test"),
      });
      await expect(dialog.getByText("Remove test.pdf")).toBeVisible();
      const visibility = (name: string) =>
        dialog.getByRole("group", {
          name: "Visibility for " + name,
          exact: true,
        });
      const choose = async (name: string, shared: boolean) => {
        const group = visibility(name);
        const me = group.getByRole("button", { name: "Only me" });
        const members = group.getByRole("button", { name: "Trip members" });
        await (shared ? members : me).click();
        await expect(me).toHaveAttribute("aria-pressed", String(!shared));
        await expect(members).toHaveAttribute("aria-pressed", String(shared));
      };
      await expect(
        visibility("test.pdf").getByRole("button", { name: "Only me" }),
      ).toHaveAttribute("aria-pressed", "true");
      await choose("test.pdf", true);
      await choose("test.pdf", false);
      await choose("test.pdf", true);
      const image = await sharp({
        create: { width: 20, height: 20, channels: 3, background: "white" },
      })
        .png()
        .toBuffer();
      await dialog.locator("input[type=file]").setInputFiles(
        ["qr.png", "park.png", "private.png"].map((name) => ({
          name,
          mimeType: "image/png",
          buffer: image,
        })),
      );
      await field("Type of qr.png").selectOption("qr");
      await field("Type of park.png").selectOption("photo");
      await choose("qr.png", true);
      await choose("park.png", true);
      await click("Continue");
    } else {
      if (kind === "Activity") {
        await field("Location").fill("Park");
        await dialog.getByRole("button", { name: /Example Park/ }).click();
        await expect(field("Itinerary title")).toHaveValue("Example Park");
        await field("Activity type").selectOption("Sightseeing");
        await dateSelected("Date");
        await field("Itinerary title").fill("Example Activity");
        await click("Continue");
        await click("Pending");
      } else if (kind === "Restaurant") {
        await field("Location").fill("Example");
        await dialog
          .getByRole("button", { name: /Example Restaurant/ })
          .click();
        await click("Booked");
        await dateSelected("Date");
        await days("Date")
          .getByRole("button", { name: "Select another day" })
          .click();
        const calendar = page.getByRole("dialog", {
          name: "Date",
          exact: true,
        });
        await expect(
          calendar.getByRole("button", { name: "2027-04-06" }),
        ).toBeEnabled();
        await calendar.getByRole("button", { name: "2027-04-02" }).click();
        await chooseTime("Reservation time", "19");
        await expect(field("End time")).toHaveCount(0);
      } else {
        await field("Location").fill("Example Hotel");
        await click("Continue");
        await click("Pending");
        await dateSelected("Check-in date");
        await expect(field("Check-in time")).toHaveText("15:00");
        await expect(field("Check-out time")).toHaveText("11:00");
        await expect(
          days("Check-out date").getByRole("button", { name: "2027-04-03" }),
        ).toHaveAttribute("aria-pressed", "true");
        for (const name of ["2027-03-31", "2027-04-06"])
          await expect(
            days("Check-in date").getByRole("button", { name }),
          ).toBeEnabled();
        await days("Check-out date")
          .getByRole("button", { name: "2027-04-04" })
          .click();
        await chooseTime("Check-out time", "11");
      }
      await expect(
        dialog.getByRole("combobox", { name: /time zone/i }),
      ).toHaveCount(0);
    }
    if (kind === "Activity") {
      await page.route(
        "**" + endpoint,
        async (route) => {
          await route.fetch();
          await route.abort();
        },
        { times: 1 },
      );
      await save();
      await expect(dialog.getByRole("alert")).toBeVisible();
      await expect(dialog.getByText("Example Activity")).toBeVisible();
    }
    await save();
    await expect(dialog).toHaveCount(0);
    await expect(
      page.getByText("Example " + kind, { exact: true }),
    ).toHaveCount(1);
  }
  const entry = (name: string) =>
    page.getByRole("listitem", { name, exact: true });
  await expect(entry("Departure · Example Flight").locator("time")).toHaveText([
    "11:00",
    "12:00",
  ]);
  await expect(
    page.getByRole("button", { name: /View .*Example Flight/ }),
  ).toHaveCount(1);
  await expect(entry("Check-in · Example Hotel").locator("time")).toHaveText(
    "15:00",
  );
  const selectDay = async (date: string) =>
    page
      .getByRole("group", { name: "Trip days" })
      .getByRole("button", { name: new RegExp(date) })
      .click();
  await selectDay("April 3, 2027");
  await expect(page.getByText("Example Hotel")).toHaveCount(0);
  await selectDay("April 4, 2027");
  await expect(entry("Check-out · Example Hotel").locator("time")).toHaveText(
    "11:00",
  );
  await page
    .getByRole("button", { name: "View Check-out Example Hotel" })
    .click();
  await expect(dialog.getByText(/Check-in · 2027-04-02/)).toBeVisible();
  await page.keyboard.press("Escape");
  await selectDay("April 2, 2027");
  const data = await (await client.get(endpoint + "?date=2027-04-02")).json();
  expect(data.tracks).toHaveLength(4);
  expect(data.tracks).toContainEqual(
    expect.objectContaining({
      activityType: "Sightseeing",
      placeId: "test-place",
      location: "Example Park",
    }),
  );
  expect(data.tracks).toContainEqual(
    expect.objectContaining({
      kind: "restaurant",
      timeZone: "America/New_York",
      time: "19:00",
      status: "booked",
    }),
  );
  expect(data.tracks).toContainEqual(
    expect.objectContaining({
      kind: "hotel",
      endDate: "2027-04-04",
      endTime: "11:00",
    }),
  );
  const flight = data.tracks[0];
  expect(flight.kind).toBe("flight");
  expect((await request.get(endpoint)).status()).toBe(401);
  expect(
    (
      await request.post("/api/sessions", {
        headers,
        data: { userId: other.userId },
      })
    ).status(),
  ).toBe(200);
  const point = { id: flight.id, version: flight.version };
  const pair = {
    day: flight.date,
    from: { ...point, event: "Departure" },
    to: { ...point, event: "Arrival" },
  };
  expect(
    (await request.post(routesPath, { headers, data: pair })).status(),
  ).toBe(404);
  expect(
    (
      await client.post(routesPath, {
        headers,
        data: { ...pair, to: { ...pair.to, version: -1 } },
      })
    ).status(),
  ).toBe(404);
  expect(
    (
      await request.delete(endpoint + "/" + flight.id, {
        headers,
        data: { version: flight.version },
      })
    ).status(),
  ).toBe(404);
  await page.getByRole("button", { name: "View Example Activity" }).click();
  await expect(
    dialog.getByText("No private booking details yet."),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText("DEN 11:00 → LAX 12:00")).toHaveCount(1);
  await page
    .getByRole("button", { name: "View Departure Example Flight" })
    .click();
  await expect(dialog.getByText("DEN 11:00 → LAX 12:00")).toBeVisible();
  await expect(dialog.getByText("TEST123")).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Open link" })).toHaveAttribute(
    "href",
    "https://example.org/booking",
  );
  await expect(
    dialog.getByRole("link", { name: "Open Gmail" }),
  ).toHaveAttribute(
    "href",
    "https://mail.google.com/mail/u/0/#inbox/EXAMPLE12345",
  );
  await expect(dialog.getByTitle("test.pdf")).toBeVisible();
  await expect(
    dialog.getByRole("link", { name: "Download test.pdf" }),
  ).toHaveAttribute("download", "test.pdf");
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await page
    .getByRole("button", { name: "Edit Departure Example Flight" })
    .click();
  await expect(dialog.getByText(/TEST123/)).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Open link" })).toHaveAttribute(
    "href",
    "https://example.org/booking",
  );
  await expect(dialog.getByText("Download test.pdf")).toBeVisible();
  expect(JSON.stringify(data)).not.toContain("TEST123");
  expect((await request.get(endpoint + "/" + flight.id)).status()).toBe(404);
  const db = new Client({
    connectionString: parseEnv(readFileSync(".env.local", "utf8")).DATABASE_URL,
  });
  await db.connect();
  const preview = endpoint + "/" + flight.id + "?preview=1";
  try {
    await db.query(
      "insert into travel.trip_members(trip_id,user_id,role) values ($1,$2,'viewer')",
      [id, other.id],
    );
    const response = await request.get(preview);
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toContain("no-store");
    const shared = await response.json();
    expect(shared.gmailRestricted).toBe(true);
    expect(
      shared.sharedBookings[0].files.map((f: { name: string }) => f.name),
    ).toEqual(["test.pdf", "qr.png", "park.png"]);
    expect(JSON.stringify(shared)).not.toMatch(
      /TEST123|EXAMPLE12345|mail.google|private.png|example.org/,
    );
    const fileUrl = shared.sharedBookings[0].files[0].data;
    expect(fileUrl).toContain("/files/");
    expect(await (await request.get(fileUrl)).text()).toBe("%PDF-1.4 test");
    const privateFile = (await (await client.get(preview)).json()).files[3]
      .data;
    expect((await request.get(privateFile)).status()).toBe(404);
    const tripPath = "/api/trips/" + id;
    const { gallery } = await (await request.get(tripPath)).json();
    expect(gallery).toHaveLength(1);
    const photo = tripPath + "/gallery?photo=" + gallery[0];
    expect((await request.get(photo)).headers()["content-type"]).toContain(
      "image/webp",
    );
    expect(
      (
        await request.patch(endpoint + "/" + flight.id, {
          headers,
          data: flight,
        })
      ).status(),
    ).toBe(403);
    await db.query(
      "delete from travel.trip_members where trip_id=$1 and user_id=$2",
      [id, other.id],
    );
    expect((await request.get(preview)).status()).toBe(404);
    expect((await request.get(photo)).status()).toBe(404);
    expect((await request.get(fileUrl)).status()).toBe(404);
  } finally {
    await db.end();
  }
  await dialog.getByRole("button", { name: "Edit details" }).click();
  await field("Name").fill("Updated flight");
  await dialog.getByRole("button", { name: "Continue" }).click();
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Updated flight")).toHaveCount(1);
  expect(
    (
      await client.patch(endpoint + "/" + flight.id, { headers, data: flight })
    ).status(),
  ).toBe(409);
  await page.reload();
  await page
    .getByRole("button", { name: "Edit Departure Updated flight" })
    .click();
  const beforeDelete = (await (await client.get(preview)).json()).files[0].data;
  await dialog.getByRole("button", { name: "Delete Trip Track" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Updated flight")).toHaveCount(0);
  expect((await client.get(beforeDelete)).status()).toBe(404);
  expect((await (await client.get(endpoint)).json()).tracks).toHaveLength(3);
  const stay = {
    id: crypto.randomUUID(),
    kind: "hotel",
    title: "Extended stay",
    status: "pending",
    date: "2027-03-31",
    endDate: "2027-04-06",
    time: "15:00",
    endTime: "11:00",
    timeZone: "America/Denver",
  };
  const added = await client.post(endpoint, { headers, data: stay });
  expect(added.status()).toBe(201);
  const extended = { startDate: stay.date, endDate: stay.endDate };
  const result = await added.json();
  expect(result.dates).toEqual(extended);
  const path = endpoint + "/" + stay.id;
  const move = await client.patch(path, {
    headers,
    data: {
      ...stay,
      date: "2027-04-02",
      endDate: "2027-04-08",
      version: result.item.version,
    },
  });
  expect(move.ok()).toBe(true);
  const moved = await move.json();
  expect(moved.dates).toEqual({ ...extended, endDate: "2027-04-08" });
  expect(
    (
      await client.delete(path, {
        headers,
        data: { version: moved.item.version },
      })
    ).ok(),
  ).toBe(true);
  await page.reload();
  for (const date of [/March 31, 2027/, /April 8, 2027/])
    await expect(page.getByRole("button", { name: date })).toHaveCount(1);
  await selectDay("April 2, 2027");
  await entry("Check-in · Example Hotel")
    .getByRole("button", { name: "Add rest" })
    .click();
  await expect(dialog.getByLabel("Check-in time")).toHaveCount(0);
  await expect(dialog.getByLabel("Check-out time")).toHaveCount(0);
  await dialog.getByRole("button", { name: "1 hr", exact: true }).click();
  await save();
  await expect(entry("Hotel rest · Example Hotel")).toContainText(
    "60 min estimated",
  );
  await expect(entry("Check-in · Example Hotel").locator("time")).toHaveText(
    "15:00",
  );
  await page.getByRole("button", { name: "Add to Itinerary" }).click();
  await dialog.getByRole("button", { name: "Hotel", exact: true }).click();
  await dialog.getByRole("button", { name: "Rest", exact: true }).click();
  const options = dialog.getByRole("group", { name: "Hotels in this trip" });
  await expect(options.getByRole("button")).toHaveCount(1);
  if (process.env.TIMELINE_SCREENSHOTS)
    await dialog.screenshot({
      path:
        "/tmp/rest-options-" + (await page.evaluate(() => innerWidth)) + ".png",
    });
  await options.getByRole("button", { name: /Example Hotel/ }).click();
  await expect(
    dialog.getByText("Example Hotel", { exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "30 min", exact: true }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Back", exact: true }).click();
  await field("Location").fill("Lakeside Inn");
  await dialog.getByRole("button", { name: "Continue", exact: true }).click();
  await dialog.getByRole("button", { name: "30 min", exact: true }).click();
  if (process.env.TIMELINE_SCREENSHOTS)
    await dialog.screenshot({
      path: "/tmp/rest-" + (await page.evaluate(() => innerWidth)) + ".png",
    });
  await save();
  await expect(entry("Hotel rest · Lakeside Inn")).toBeVisible();
  await page.reload();
  await expect(entry("Hotel rest · Lakeside Inn")).toContainText(
    "30 min estimated",
  );
  const rests = (await (await client.get(endpoint)).json()).tracks.filter(
    (t: { hotelMode: string }) => t.hotelMode === "rest",
  );
  expect(rests).toHaveLength(2);
  for (const t of rests)
    expect(t).toMatchObject({
      kind: "hotel",
      time: "",
      endTime: "",
      endDate: "",
      date: "2027-04-02",
    });
});

test("one-click Editor invites, comment permissions, access changes and conflict protection", async ({
  page,
  browser,
  request,
  baseURL,
}) => {
  test.setTimeout(90000);
  const [owner, friend, second] = await fixtureAccounts(3);
  const headers = { Origin: baseURL! };
  const client = page.request;
  const guest = await browser.newPage({ baseURL });
  try {
    expect(
      (
        await client.post("/api/sessions", {
          headers,
          data: { userId: owner.userId },
        })
      ).status(),
    ).toBe(200);
    const trip = await client.post("/api/trips", {
      headers,
      multipart: {
        destinations: JSON.stringify([
          { cityId: 5419384, countryCode: "US", timeZone: "America/Denver" },
        ]),
        startDate: "2027-04-01",
        endDate: "2027-04-02",
      },
    });
    const { id } = await trip.json();
    const base = "/api/trips/" + id;
    const seed = {
      id: crypto.randomUUID(),
      kind: "activity",
      title: "Museum",
      date: "2027-04-01",
      timeZone: "America/Denver",
      status: "booked",
      location: "Denver",
      notes: "Private notes",
      bring: "Private bag",
      booking: {
        files: [
          {
            name: "large.pdf",
            data:
              "data:application/pdf;base64," +
              Buffer.from("%PDF-1.4" + "x".repeat(3_200_000)).toString(
                "base64",
              ),
          },
          ...Array.from({ length: 48 }, (_, i) => ({
            name: i + ".pdf",
            data: "data:application/pdf;base64,JVBERi0xLjQ=",
          })),
          {
            name: "last.png",
            kind: "photo",
            data: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
          },
        ],
        confirmation: "TICKET123",
        shareConfirmation: true,
        link: "https://example.org/private",
        gmail: "https://mail.google.com/mail/u/0/#inbox/SECRET12345",
      },
    };
    const created = await client.post(base + "/tracks", {
      headers,
      data: seed,
    });
    expect(created.status()).toBe(201);
    const { item } = await created.json();
    const track = base + "/tracks/" + item.id;
    const savedFiles = (await (await client.get(track + "?preview=1")).json())
      .files;
    expect(savedFiles).toHaveLength(50);
    expect(savedFiles[0].data.length).toBeGreaterThan(4_100_000);
    expect(savedFiles[49].name).toBe("last.png");
    await page.goto("/trips/" + id);
    if (test.info().project.name === "desktop") {
      test.setTimeout(180000);
      const filePath = base + "/files/" + crypto.randomUUID();
      const big = {
        ...seed,
        id: crypto.randomUUID(),
        title: "Large ticket",
        booking: {
          ...seed.booking,
          files: [
            {
              data: filePath,
              size: 100_000_000,
              mime: "application/pdf",
              name: "ticket.pdf",
            },
          ],
        },
      };
      const upload = async (part: number) => {
        const bytes = Buffer.alloc(2_000_000, part);
        if (!part) bytes.write("%PDF-1.4");
        const r = await client.put(filePath, {
          headers: {
            ...headers,
            "Content-Type": "application/pdf",
            "X-File-Size": "100000000",
            "X-File-Part": String(part),
          },
          data: bytes,
        });
        expect(r.status()).toBe(200);
        await r.dispose();
      };
      await upload(0);
      expect(
        (await client.post(base + "/tracks", { headers, data: big })).status(),
      ).toBe(422);
      for (let i = 1; i < 50; i++) await upload(i);
      expect(
        (await client.post(base + "/tracks", { headers, data: big })).status(),
      ).toBe(201);
      const sizes = await page.evaluate(async (path) => {
        const response = await fetch(path);
        const reader = response.body!.getReader();
        let n = 0,
          last = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          n += value.length;
          last = value[value.length - 1];
        }
        return [n, last];
      }, filePath);
      expect(sizes).toEqual([100_000_000, 49]);
    }
    // Exercise the two limits together, as well as a single multi-part file above.
    const count = test.info().project.name === "desktop" ? 50 : 1;
    const files: import("../../src/features/trip/booking").BookingFile[] = [];
    for (let i = 0; i < count; i++) {
      const path = base + "/files/" + crypto.randomUUID();
      const bytes = Buffer.alloc(2_000_000, i);
      bytes.write("%PDF-1.4");
      const upload = await client.put(path, {
        headers: {
          ...headers,
          "Content-Type": "application/pdf",
          "X-File-Size": String(bytes.length),
          "X-File-Part": "0",
        },
        data: bytes,
      });
      expect(upload.status()).toBe(200);
      await upload.dispose();
      files.push({
        name: "pass-" + i + ".pdf",
        data: path,
        mime: "application/pdf",
        size: bytes.length,
        shared: true,
      });
    }
    const passes = {
      ...seed,
      id: crypto.randomUUID(),
      title: "Travel passes",
      booking: { ...seed.booking, files },
    };
    if (count === 50) {
      const overflow = async (extra: typeof files) =>
        client.post(base + "/tracks", {
          headers,
          data: { ...passes, booking: { ...passes.booking, files: extra } },
        });
      expect((await overflow([...files, files[0]])).status()).toBe(422);
      expect(
        (
          await overflow([{ ...files[0], size: 2_000_001 }, ...files.slice(1)])
        ).status(),
      ).toBe(422);
    }
    expect(
      (await client.post(base + "/tracks", { headers, data: passes })).status(),
    ).toBe(201);
    const passPath = files[count - 1].data;
    await page.getByLabel("Trip options").click();
    await expect(page.getByText("Copy member link")).toHaveCount(0);
    await page.evaluate(() =>
      Object.defineProperty(navigator, "clipboard", { value: undefined }),
    );
    await page.getByRole("button", { name: "Share", exact: true }).click();
    const input = page.getByLabel("Invite link", { exact: true });
    await expect(input).toBeVisible();
    const join = { path: new URL(await input.inputValue()).pathname };
    expect(join.path).toMatch(/^\/join\//);
    const previewPath = (path: string) =>
      "/api/invitations/" + path.split("/").pop();
    const api = previewPath(join.path);
    const preview = await request.get(api);
    expect(preview.headers()["cache-control"]).toContain("no-store");
    expect((await preview.json()).role).toBe("editor");
    expect(await preview.text()).not.toMatch(/Museum|TICKET123|SECRET12345/);
    expect((await client.post(base + "/shares", { headers })).status()).toBe(
      404,
    );
    const links = base + "/members";
    const list = async () => (await client.get(links)).json();
    expect((await list()).links).toHaveLength(1);
    const invite = async () =>
      (
        await client.post(base + "/invitations", {
          headers,
          data: { role: "viewer" },
        })
      ).json();
    const revoked = await invite();
    await client.delete(base + "/invitations/" + revoked.handle, { headers });
    const redeem = (who: typeof client, path: string) =>
      who.post("/api/invitations/redeem", {
        headers,
        data: { token: path.split("/").pop() },
      });
    expect((await request.get(previewPath(revoked.path))).status()).toBe(404);
    await guest.goto(join.path);
    await guest.getByLabel("UserID", { exact: true }).fill(friend.userId);
    await guest.getByRole("button", { name: "Sign in" }).click();
    await expect(
      guest.getByRole("button", { name: "Join Trip" }),
    ).toBeVisible();
    expect((await guest.request.get(base)).status()).toBe(404);
    await guest.getByRole("button", { name: "Join Trip" }).click();
    await expect(guest).toHaveURL(new RegExp("/trips/" + id));
    const viewer = guest.request;
    const download = await viewer.get(passPath);
    expect(download.status()).toBe(200);
    expect((await download.body()).length).toBe(2_000_000);
    expect(download.headers()["cache-control"]).toContain("no-store");
    await download.dispose();
    expect((await viewer.get(links)).status()).toBe(403);
    expect(
      (await viewer.post(base + "/invitations", { headers })).status(),
    ).toBe(403);
    const booking = await (await viewer.get(track + "?preview=1")).json();
    expect(booking.gmailRestricted).toBe(true);
    expect(booking.sharedBookings[0].confirmation).toBe("TICKET123");
    expect(JSON.stringify(booking)).not.toContain("SECRET12345");
    const members = await list();
    expect(JSON.stringify(members)).not.toContain(friend.id);
    const member = links + "/" + members.members[0].handle;
    expect(members.members[0].role).toBe("editor");
    const discussion = base + "/discussion";
    const post = async (who: typeof client, data: Record<string, string>) =>
      who.post(discussion, { headers, data });
    expect(
      (await post(client, { action: "note", body: "Meeting point?" })).status(),
    ).toBe(201);
    const thread = async () =>
      (await (await viewer.get(discussion)).json()).threads[0];
    const root = await thread();
    expect(root.deletable).toBe(false);
    expect(
      (await post(viewer, { action: "delete", thread: root.id })).ok(),
    ).toBe(false);
    expect(
      (
        await post(viewer, { action: "reply", thread: root.id, body: "Lobby" })
      ).status(),
    ).toBe(201);
    const reply = (await thread()).replies[0];
    expect(
      (
        await post(viewer, {
          action: "deleteReply",
          thread: root.id,
          reply: reply.id,
        })
      ).ok(),
    ).toBe(true);
    expect((await thread()).replies).toHaveLength(0);
    await post(viewer, { action: "reply", thread: root.id, body: "Entrance" });
    expect(
      (await post(client, { action: "delete", thread: root.id })).ok(),
    ).toBe(true);
    expect(await thread()).toBeUndefined();
    const editHeader = () =>
      viewer.patch(base, {
        headers,
        multipart: {
          destinations: JSON.stringify([
            { cityId: 5419384, countryCode: "US", timeZone: "America/Denver" },
          ]),
          startDate: "2027-04-01",
          endDate: "2027-04-03",
        },
      });
    expect((await editHeader()).ok()).toBe(true);
    await page.reload();
    await page
      .getByRole("button", { name: "Edit Museum", exact: true })
      .click();
    const editor = page.getByRole("dialog");
    const press = (name: string) =>
      editor.getByRole("button", { name, exact: true }).click();
    await press("Edit details");
    await editor
      .getByLabel("Itinerary title", { exact: true })
      .fill("My pending draft");
    await press("Continue");
    await page.route(
      "**/tracks/" + item.id,
      (route) => route.abort("connectionfailed"),
      { times: 1 },
    );
    await press("Save changes");
    await expect(editor.getByRole("alert")).toContainText("Could not sync");
    await expect(editor).toContainText("My pending draft");
    expect(
      (
        await viewer.patch(track, {
          headers,
          data: { ...item, title: "New museum" },
        })
      ).ok(),
    ).toBeTruthy();
    await press("Save changes");
    await expect(editor).toContainText("Latest version");
    await expect(editor).toContainText("New museum");
    await press("Keep my draft");
    await expect(editor).toContainText("My pending draft");
    await press("Save changes");
    await expect(editor).toHaveCount(0);
    await page.reload();
    await expect(
      page.getByRole("button", { name: "Edit My pending draft" }),
    ).toBeVisible();
    expect((await client.patch(track, { headers, data: item })).status()).toBe(
      409,
    );
    expect(
      (await client.patch(member, { headers, data: { role: "viewer" } })).ok(),
    ).toBe(true);
    expect((await editHeader()).ok()).toBe(false);
    expect((await viewer.patch(track, { headers, data: item })).status()).toBe(
      403,
    );
    expect((await viewer.delete(member, { headers })).status()).toBe(403);
    expect((await client.delete(member, { headers })).ok()).toBeTruthy();
    expect((await viewer.get(track + "?preview=1")).status()).toBe(404);
    expect((await viewer.get(passPath)).status()).toBe(404);
    expect((await redeem(viewer, revoked.path)).status()).toBe(404);
    expect((await redeem(viewer, join.path)).status()).toBe(404);
    expect(
      (
        await request.post("/api/sessions", {
          headers,
          data: { userId: second.userId },
        })
      ).status(),
    ).toBe(200);
    const single = await invite();
    const results = await Promise.all([
      redeem(request, single.path),
      redeem(viewer, single.path),
    ]);
    expect(results.map((r) => r.status()).sort()).toEqual([200, 404]);
    expect((await list()).members).toHaveLength(1);
  } finally {
    await guest.close();
  }
});

test("Wishlist saves undated ideas, groups by type and keeps the selected day", async ({
  page,
  baseURL,
}, info) => {
  const headers = { Origin: baseURL! };
  const [owner] = await fixtureAccounts(1);
  const client = page.request;
  expect(
    (
      await client.post("/api/sessions", {
        headers,
        data: { userId: owner.userId },
      })
    ).ok(),
  ).toBeTruthy();
  const { id } = await (
    await client.post("/api/trips", {
      headers,
      multipart: {
        destinations: JSON.stringify([
          { cityId: 5419384, countryCode: "US", timeZone: "America/Denver" },
        ]),
        startDate: "2027-04-01",
        endDate: "2027-04-05",
      },
    })
  ).json();
  const endpoint = "/api/trips/" + id + "/tracks";
  await page.goto("/trips/" + id + "?date=2027-04-02");
  const list = page.getByRole("complementary", { name: "Wishlist" });
  const open = async () => {
    if (info.project.name === "mobile")
      await list.getByRole("button", { name: /Wishlist ·/ }).click();
  };
  await open();
  const dialog = page.getByRole("dialog");
  for (const [kind, title, label] of [
    ["Activity", "Art museum", "Name"],
    ["Restaurant", "Garden café", "Restaurant name"],
    ["Hotel", "Park hotel", "Hotel name"],
    ["Flight", "Flight to Denver", "Name"],
  ]) {
    await list.getByRole("button", { name: "Add to Wishlist" }).click();
    const click = (name: string) =>
      dialog.getByRole("button", { name, exact: true }).click();
    await click(kind);
    await dialog.getByLabel(label, { exact: true }).fill(title);
    await click("Continue");
    await expect(
      dialog.getByRole("button", { name: /^(Pending|Booked)$/i }),
    ).toHaveCount(0);
    await click("30 min");
    await click("30 min");
    await expect(
      dialog.getByRole("button", { name: "30 min" }),
    ).toHaveAttribute("aria-pressed", "false");
    if (kind === "Activity") await click("1 hr");
    await click("Add to Wishlist");
    await expect(list.getByText(title, { exact: true })).toBeVisible();
  }
  await page.reload();
  await open();
  await expect(list.getByRole("heading", { level: 3 })).toHaveText([
    "flight",
    "hotel",
    "restaurant",
    "activity",
  ]);
  await expect(list).toContainText("60 min");
  await expect(list).not.toContainText(/pending|booked/i);
  if (info.project.name === "desktop") {
    const rail = await list.boundingBox();
    const map = await page
      .getByRole("region", { name: "Trip map" })
      .boundingBox();
    const day = await page.locator(".trip-tools").boundingBox();
    expect(rail!.width).toBeCloseTo(day!.width, 0);
    expect(map!.x).toBeCloseTo(rail!.x, 0);
    expect(map!.width).toBeCloseTo(rail!.width, 0);
    expect(map!.height).toBeCloseTo(rail!.height, 0);
    expect(map!.y).toBeGreaterThan(rail!.y + rail!.height);
  }
  await expect(page.getByText("No plans yet")).toBeVisible();
  await expect(
    page.getByRole("button", { name: /April 2, 2027/ }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(
    (await (await client.get(endpoint + "?date=2027-04-02")).json()).tracks,
  ).toHaveLength(0);
  expect(
    (await (await client.get(endpoint + "?planning_state=wishlist")).json())
      .tracks,
  ).toHaveLength(4);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  if (process.env.WISHLIST_SCREENSHOTS)
    await page.screenshot({
      path: "/tmp/wishlist-" + info.project.name + ".png",
    });

  const move = page.getByRole("button", {
    name: "Move Art museum",
    exact: true,
  });
  const timeline = page.locator(".trip-timeline");
  if (info.project.name === "desktop") {
    const card = list.locator("[data-move-card]").filter({ has: move });
    const shadow = () => card.evaluate((el) => getComputedStyle(el).boxShadow);
    const originalShadow = await shadow();
    await move.hover();
    await page.mouse.down();
    const source = page.locator("[data-moving]");
    await expect(source).toHaveAttribute("data-moving", "pressed");
    await expect(source).not.toHaveCSS("box-shadow", "none");
    await timeline.getByText("No plans yet").hover();
    await expect(source).toHaveAttribute("data-moving", "dragging");
    await expect(page.locator("[data-move-target]")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await expect(page.locator("[data-moving],[data-move-target]")).toHaveCount(
      0,
    );
    await expect.poll(shadow).toBe(originalShadow);
    // A control outside the drop zones can consume the release event.
    await move.hover();
    await page.mouse.down();
    await page.mouse.move(5, 300);
    await expect(source).toHaveAttribute("data-moving", "dragging");
    await page.evaluate(() =>
      document.addEventListener(
        "pointerup",
        (event) => event.stopPropagation(),
        { once: true },
      ),
    );
    await page.mouse.up();
    await expect.poll(shadow, { timeout: 1500 }).toBe(originalShadow);
    await expect(page.locator("[data-moving],[data-move-target]")).toHaveCount(
      0,
    );
    await move.dragTo(timeline.getByText("No plans yet"));
  } else {
    await move.click();
    await page.getByRole("button", { name: "Morning", exact: true }).click();
  }
  await expect(timeline.getByText("Art museum", { exact: true })).toBeVisible();
  await expect(page.getByText(/· Saved/)).toBeVisible();
  await page.reload();
  await expect(timeline.getByText("Art museum", { exact: true })).toBeVisible();
  if (info.project.name === "mobile")
    await expect(timeline.getByText("Morning", { exact: true })).toBeVisible();
  if (info.project.name === "desktop")
    await move.dragTo(list.getByRole("heading", { level: 2 }));
  else {
    await move.click();
    await page.getByRole("button", { name: "Move to Wishlist" }).click();
  }
  await expect(page.getByText("Moved to Wishlist · Saved")).toBeVisible();
  await expect(timeline.getByText("No plans yet")).toBeVisible();
  const saved = (
    await (await client.get(endpoint + "?planning_state=wishlist")).json()
  ).tracks;
  expect(
    saved.find((t: { title: string }) => t.title === "Art museum"),
  ).toMatchObject({ estimatedMinutes: "60", version: 3 });

  const day = "2027-04-02";
  const fixed = {
    id: crypto.randomUUID(),
    kind: "restaurant",
    title: "Dinner",
    date: day,
    time: "19:00",
    status: "booked",
    timeZone: "America/Denver",
  };
  const result = await client.post(endpoint, { headers, data: fixed });
  expect(result.status()).toBe(201);
  const patch = (id: string, version: number, day: string, signature = "") =>
    client.patch(endpoint + "/" + id, {
      headers,
      data: { version, move: { day }, signature },
    });
  expect((await patch(fixed.id, 1, "2027-04-03")).status()).toBe(422);
  expect((await patch(fixed.id, 1, "")).status()).toBe(200);
  expect((await patch(fixed.id, 1, day)).status()).toBe(409);
  expect((await patch(fixed.id, 2, "2027-04-03")).status()).toBe(422);
  const restore = await patch(fixed.id, 2, day);
  expect(restore.status()).toBe(200);
  expect((await restore.json()).tracks).toContainEqual(
    expect.objectContaining(fixed),
  );
  const idea = saved.find((t: { title: string }) => t.title === "Art museum");
  expect((await patch(idea.id, 3, day)).status()).toBe(409);
  if (info.project.name === "desktop") {
    await page.reload();
    await move.click();
    await page.getByRole("button", { name: "Before Dinner" }).click();
    await expect(page.getByText(/· Saved/)).toBeVisible();
    await expect(timeline.locator("li[aria-label]")).toHaveText([
      /Art museum/,
      /Dinner/,
    ]);
    await move.click();
    await page.getByRole("button", { name: /Add to end/ }).click();
    await expect(timeline.locator("li[aria-label]")).toHaveText([
      /Dinner/,
      /Art museum/,
    ]);
    await expect(page.getByText(/· Saved/)).toBeVisible();
    await page.reload();
    await expect(timeline.locator("li[aria-label]")).toHaveText([
      /Dinner/,
      /Art museum/,
    ]);
    await move.click();
    await page.getByLabel("Move to date").fill("2027-04-03");
    await page.getByRole("button", { name: "Move to 2027-04-03" }).click();
    await expect(page.getByText("Added to 2027-04-03 · Saved")).toBeVisible();
    await expect(timeline.getByText("Dinner", { exact: true })).toHaveCount(0);
    expect(
      (await (await client.get(endpoint + "?date=2027-04-03")).json()).tracks,
    ).toContainEqual(
      expect.objectContaining({ id: idea.id, date: "2027-04-03", time: "" }),
    );
  }
  if (info.project.name === "mobile") {
    await page.reload();
    await timeline.scrollIntoViewIfNeeded();
    await open();
    await move.scrollIntoViewIfNeeded();
    const cdp = await page.context().newCDPSession(page);
    const box = await move.boundingBox();
    const point = { x: box!.x + 12, y: box!.y + 14 };
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [point],
    });
    await expect(
      list.getByRole("button", { name: /Wishlist ·/ }),
    ).toHaveAttribute("aria-expanded", "false");
    await expect(
      page.getByRole("button", { name: "Add at end" }),
    ).toBeVisible();
    await expect(page.getByText("Art museum", { exact: true })).toHaveCount(1);
    const dest = await timeline
      .getByText("Dinner", { exact: true })
      .boundingBox();
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: dest!.x + 12, y: dest!.y + 6 }],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect(page.getByText(/· Saved/)).toBeVisible();
    await expect(
      timeline.getByText("Art museum", { exact: true }),
    ).toBeVisible();
  }
});
