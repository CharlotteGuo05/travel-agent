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
  const dialog = page.getByRole("form", { name: "Trip header" });
  const country = dialog.getByRole("combobox", { name: "Country / region" });
  const city = dialog.getByRole("combobox", { name: "City", exact: true });
  const zone = dialog.getByRole("combobox", { name: "Time zone", exact: true });
  await expect(country).toHaveCount(0);
  await expect(zone).toHaveCount(0);
  const today = await page.evaluate(() =>
    new Date().toLocaleDateString("sv-SE"),
  );
  await expect(dialog.getByLabel("Start date")).toHaveValue(today);
  await expect(dialog.getByLabel("End date")).toHaveValue(today);
  await city.first().fill("Osaka");
  await dialog
    .getByRole("option", { name: /^Osaka/ })
    .first()
    .click();
  await dialog.getByRole("button", { name: "Add destination" }).click();
  await city.last().fill("Seoul");
  await dialog
    .getByRole("option", { name: /^Seoul/ })
    .first()
    .click();
  await dialog.getByRole("button", { name: "Move destination 2 up" }).click();
  await expect(city.first()).toHaveValue("Seoul");
  await dialog.getByRole("button", { name: "Move destination 2 up" }).click();
  await dialog.getByRole("button", { name: "Add destination" }).click();
  await dialog.getByRole("button", { name: "Remove destination 3" }).click();
  await dialog.getByLabel("Start date").fill("2090-04-02");
  await dialog.getByLabel("End date").fill("2090-04-01");

  await dialog.getByRole("button", { name: "Cover emoji" }).click();
  await dialog.getByRole("button", { name: "🌸" }).click();
  await expect(dialog.getByLabel("Custom emoji")).toHaveValue("🌸");
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog.getByRole("alert")).toContainText("before");
  await dialog.getByLabel("End date").fill("2090-04-02");
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(page.locator("time")).toHaveAttribute("datetime", "2090-04-02");
  await expect(
    page.getByRole("heading", { name: /Osaka → Seoul/ }),
  ).toBeVisible();
  await expect(page.getByText(/0 nights/)).toBeVisible();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await dialog.getByLabel("End date").fill("2090-04-03");
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText(/1 night/)).toBeVisible();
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
    (
      await request.delete(path, { headers, data: { name: "Denver" } })
    ).status(),
  ).toBe(401);
  expect(
    (
      await client.delete(path, { headers, data: { name: "Wrong name" } })
    ).status(),
  ).toBe(404);
  expect((await client.get(path)).status()).toBe(200);
  expect(
    (await client.delete(path, { headers, data: { name: "Denver" } })).status(),
  ).toBe(200);
  expect((await client.get(path)).status()).toBe(404);
  expect((await client.get(path + "/cover")).status()).toBe(404);
});
