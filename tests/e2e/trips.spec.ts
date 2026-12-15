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
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("City").fill("Osaka");
  await dialog.getByLabel("Country").fill("Japan");
  await dialog.getByLabel("Start date").fill("2090-04-02");
  await dialog.getByLabel("End date").fill("2090-04-01");
  await dialog.getByLabel("Destination time zone").fill("Asia/Tokyo");
  await dialog.getByLabel("Cover emoji").fill("🌸");
  await dialog.getByRole("button", { name: "Create Trip" }).click();
  await expect(dialog.getByRole("alert")).toContainText("before");
  await dialog.getByLabel("End date").fill("2090-04-02");
  await dialog.getByRole("button", { name: "Create Trip" }).click();
  await expect(page.locator("time")).toHaveAttribute("datetime", "2090-04-02");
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
  const fields = {
    city: "Denver",
    country: "USA",
    startDate: "2000-01-01",
    endDate: "2000-01-02",
    timeZone: "America/Denver",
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
});
