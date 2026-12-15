import { test, expect } from "@playwright/test";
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
  expect((await client.post("/api/users", { headers })).status()).toBe(201);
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
  await page.goto("/trips/" + id + "?date=2027-04-02");
  const dialog = page.getByRole("dialog");
  const field = (name: string) => dialog.getByLabel(name, { exact: true });
  const save = () =>
    dialog.getByRole("button", { name: "Add to Trip" }).click();
  for (const kind of [
    "Activity",
    "Restaurant",
    "Reservation",
    "Hotel",
    "Flight",
  ]) {
    await page.getByRole("button", { name: "Add to Trip" }).click();
    await field("Type").selectOption(kind.toLowerCase());
    await expect(
      field(
        kind === "Hotel"
          ? "Check-in date"
          : kind === "Flight"
            ? "Departure date"
            : "Date",
      ),
    ).toHaveValue("2027-04-02");
    const name = field(kind === "Hotel" ? "Hotel name" : "Name");
    await name.fill("Example " + kind);
    if (kind === "Hotel") await field("Check-out date").fill("2027-04-04");
    if (kind === "Flight") {
      await field("Airline").fill("Example Air");
      await field("Flight number").fill("101");
      await field("Departure airport").fill("DEN");
      await field("Arrival airport").fill("LAX");
      await field("Departure time").fill("11:00");
      await field("Arrival date").fill("2027-04-02");
      await field("Arrival time").fill("09:00");
      await field("Arrival time zone").selectOption("America/Los_Angeles");
      await save();
      await expect(dialog.getByText(/across time zones/)).toBeVisible();
      await field("Arrival time").fill("12:00");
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
      await expect(name).toHaveValue("Example Activity");
    }
    await save();
    await expect(dialog).toHaveCount(0);
    await expect(
      page.getByText("Example " + kind, { exact: true }),
    ).toHaveCount(1);
  }
  const data = await (await client.get(endpoint + "?date=2027-04-02")).json();
  expect(data.tracks).toHaveLength(5);
  const flight = data.tracks[0];
  expect(flight.kind).toBe("flight");
  expect((await request.get(endpoint)).status()).toBe(401);
  await request.post("/api/users", { headers });
  expect(
    (
      await request.delete(endpoint + "/" + flight.id, {
        headers,
        data: { version: flight.version },
      })
    ).status(),
  ).toBe(404);
  await page.getByRole("button", { name: "Edit Example Flight" }).click();
  await field("Name").fill("Updated flight");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Updated flight")).toBeVisible();
  expect(
    (
      await client.patch(endpoint + "/" + flight.id, { headers, data: flight })
    ).status(),
  ).toBe(409);
  await page.reload();
  await page.getByRole("button", { name: "Edit Updated flight" }).click();
  await dialog.getByRole("button", { name: "Delete Trip Track" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Updated flight")).toHaveCount(0);
  expect((await (await client.get(endpoint)).json()).tracks).toHaveLength(4);
});
