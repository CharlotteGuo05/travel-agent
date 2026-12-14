import { test, expect } from "@playwright/test";
test("opens the home page without horizontal scrolling", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle("Travel Agent");
  await expect(
    page.getByRole("heading", { level: 1, name: "Travel Agent" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
