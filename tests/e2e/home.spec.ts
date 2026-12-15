import { test, expect } from "@playwright/test";

test("opens an empty Trip list without sample content", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle("Travel Agent");
  await expect(
    page.getByRole("heading", { level: 1, name: "Upcoming Trips" }),
  ).toBeVisible();
  await expect(page.getByText("Your trips will appear here.")).toBeVisible();
  await expect(
    page.getByText(/Chicago|Design preview|Add to trip/i),
  ).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("guest sign-in opens Me and returning to Trip keeps the list empty", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByLabel("UserID", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Trip", exact: true }).click();
  await expect(page.getByText("Your trips will appear here.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in" })).toBeInViewport();
});
