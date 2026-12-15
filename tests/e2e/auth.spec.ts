import { test, expect, chromium, type Page } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

test.skip(process.env.TEST_AUTH !== "1", "Needs a local PostgreSQL instance");
test.use({ trace: "off" });
async function account(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "Me", exact: true }).click();
}
test("an account survives browser restart and logout revokes only this device", async ({
  page,
  baseURL,
  request,
}) => {
  const dir = await mkdtemp(join(tmpdir(), "travel-test-"));
  const launch = () => chromium.launchPersistentContext(dir, { baseURL });
  let browser = await launch();
  try {
    const first = await browser.newPage();
    await account(first);
    await first.getByRole("button", { name: "Create UserID" }).click();
    await expect(first.getByText("Signed in", { exact: true })).toBeVisible();
    const id = await first.locator("code").innerText();
    const cookie = (await browser.cookies()).find(
      (c) => c.name === "travel_local",
    )!;
    expect(cookie.httpOnly).toBeTruthy();
    expect(cookie.sameSite).toBe("Lax");
    expect(cookie.expires).toBeGreaterThan(Date.now() / 1000 + 29 * 86400);
    await browser.close();
    browser = await launch();
    const reopened = await browser.newPage();
    await account(reopened);
    await expect(
      reopened.getByRole("button", { name: "Show UserID" }),
    ).toBeVisible();
    expect((await reopened.locator("code").innerText()) === id).toBe(false);
    await reopened.getByRole("button", { name: "Show UserID" }).click();
    await expect
      .poll(async () => (await reopened.locator("code").innerText()) === id)
      .toBe(true);
    await account(page);
    const input = page.getByLabel("UserID", { exact: true });
    await input.fill("wrong");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("status")).toContainText("Check your UserID");
    await reopened
      .context()
      .grantPermissions(["clipboard-read", "clipboard-write"]);
    await reopened.getByRole("button", { name: "Hide UserID" }).click();
    await reopened.getByRole("button", { name: "Copy UserID" }).click();
    await expect(reopened.getByRole("status")).toContainText("UserID copied");
    const copied = await reopened.evaluate(() =>
      navigator.clipboard.readText(),
    );
    expect(copied === id).toBe(true);
    await input.fill(copied);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
    await reopened.getByRole("button", { name: "Sign out" }).click();
    await expect(
      reopened.getByRole("button", { name: "Sign in" }),
    ).toBeVisible();
    await account(reopened);
    await expect(
      reopened.getByRole("button", { name: "Sign in" }),
    ).toBeVisible();
    const stale = await request.get("/api/me", {
      headers: { Cookie: cookie.name + "=" + cookie.value },
    });
    expect(stale.status()).toBe(401);
    await account(page);
    await page.getByRole("button", { name: "Show UserID" }).click();
    await expect
      .poll(async () => (await page.locator("code").innerText()) === id)
      .toBe(true);
  } finally {
    await browser.close();
    await rm(dir, { recursive: true, force: true });
  }
});
test("rejects cross-origin writes and omits the credential from session reads", async ({
  request,
  baseURL,
}) => {
  expect(
    (
      await request.post("/api/users", {
        headers: { Origin: "https://example.org" },
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await request.post("/api/users", { headers: { Origin: baseURL! } })
    ).status(),
  ).toBe(201);
  const profile = await request.get("/api/me");
  expect(await profile.json()).toEqual({
    displayName: "Traveler",
    avatar: "Initials",
  });
  expect(profile.headers()["cache-control"]).toContain("no-store");
});

test("updates the signed-in profile and keeps the UserID hidden on refresh", async ({
  page,
  baseURL,
  request,
}) => {
  const headers = { Origin: baseURL! };
  const data = { displayName: "Test traveler", avatar: "Sun" };
  expect((await request.patch("/api/me", { headers, data })).status()).toBe(
    401,
  );
  await page.goto("/me");
  await page.getByRole("button", { name: "Create UserID" }).click();
  await page.getByRole("button", { name: "Edit profile" }).click();
  const name = page.getByLabel("Display name");
  await name.fill("   ");
  await expect(
    page.getByRole("button", { name: "Save changes" }),
  ).toBeDisabled();
  await name.fill("  Test traveler ");
  await page.getByRole("button", { name: "Sun", exact: true }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status")).toContainText("Profile saved");
  await page.reload();
  await expect(
    page.getByRole("heading", { name: data.displayName }),
  ).toBeVisible();
  await expect(page.getByRole("img", { name: "Sun avatar" })).toBeVisible();
  await expect(page.getByText("No trips shared yet.")).toBeVisible();
  await expect(page.getByText("No trips created yet.")).toBeVisible();
  await expect(page.locator("code")).toHaveText("••••••••••••");
  const client = page.context().request;
  expect((await request.post("/api/users", { headers })).status()).toBe(201);
  expect(await (await request.get("/api/me")).json()).toEqual({
    displayName: "Traveler",
    avatar: "Initials",
  });
  expect(
    (
      await client.patch("/api/me", {
        headers,
        data: { ...data, userId: "another" },
      })
    ).status(),
  ).toBe(422);
  expect(
    (
      await client.patch("/api/me", {
        headers: { Origin: "https://example.org" },
        data,
      })
    ).status(),
  ).toBe(403);
  expect(await (await client.get("/api/me")).json()).toEqual(data);
});
test("emoji avatar persists and can switch back to initials", async ({
  page,
}) => {
  await page.goto("/me");
  await page.getByRole("button", { name: "Create UserID" }).click();
  const edit = page.getByRole("button", { name: "Edit profile" });
  const save = page.getByRole("button", { name: "Save changes" });
  await edit.click();
  const field = page.getByLabel("Custom emoji");
  await page.getByRole("button", { name: "🐼" }).click();
  await expect(field).toHaveValue("🐼");
  await field.fill("😀😀");
  await expect(save).toBeDisabled();
  await field.fill("👩🏽‍💻");
  await save.click();
  await expect(page.getByRole("img", { name: "👩🏽‍💻 avatar" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("img", { name: "👩🏽‍💻 avatar" })).toBeVisible();
  await edit.click();
  await page.getByRole("button", { name: "Initials" }).click();
  await save.click();
  await expect(
    page.getByRole("img", { name: "Initials avatar" }),
  ).toBeVisible();
});
