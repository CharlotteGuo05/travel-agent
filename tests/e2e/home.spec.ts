import { test, expect } from "@playwright/test";
test("opens the home page without horizontal scrolling", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle("Travel Agent");
  await expect(
    page.getByRole("heading", { level: 1, name: "Chicago" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("previews dates, a long title, an empty day and a temporary Trip Track", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await page.getByRole("button", { name: /Fri/i }).click();
  await expect(page.getByText(/Chicago Architecture/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    375,
  );
  await page.getByRole("button", { name: /Sat/i }).click();
  await expect(page.getByText("No plans yet")).toBeVisible();
  const trigger = page.getByRole("button", { name: "Add to trip" });
  await trigger.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeInViewport();
  await expect(
    dialog.getByRole("button", { name: "Add Trip Track" }),
  ).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await trigger.click();
  await dialog.getByLabel("Name").fill("Lake walk");
  await dialog.getByRole("button", { name: "Add Trip Track" }).click();
  await expect(page.getByText("Lake walk")).toBeVisible();
  await expect(page.getByText("Pending")).toBeVisible();
  await page.getByRole("button", { name: "Me", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Me" })).toBeVisible();
  await page.getByRole("button", { name: "Trip", exact: true }).click();
  await expect(page.getByText("Lake walk")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: /Sat/i }).click();
  await expect(page.getByText("No plans yet")).toBeVisible();
});
