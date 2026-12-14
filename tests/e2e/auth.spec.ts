import { test, expect, chromium, type Page } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

test.skip(process.env.TEST_AUTH !== "1", "Needs a local PostgreSQL instance");
test.use({ trace: "off" });
async function account(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Me", exact: true }).click();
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
    await input.fill(id);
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
  expect(await profile.json()).toEqual({ displayName: "Traveler" });
  expect(profile.headers()["cache-control"]).toContain("no-store");
});
