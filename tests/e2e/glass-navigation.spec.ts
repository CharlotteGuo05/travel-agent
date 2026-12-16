import { expect, test } from "@playwright/test";

test("glass navigation keeps links accessible and follows the active page", async ({
  page,
}) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  const trip = nav.getByRole("link", { name: "Trip" });
  const me = nav.getByRole("link", { name: "Me" });
  await expect(trip).toHaveAttribute("aria-current", "page");
  await expect(nav.locator(".travel-glass")).toBeVisible();
  await me.focus();
  await page.keyboard.press("Enter");
  await expect(me).toHaveAttribute("aria-current", "page");
  await expect(trip).not.toHaveAttribute("aria-current", "page");
  await page.emulateMedia({ forcedColors: "active" });
  await expect(nav.locator(".travel-glass")).toBeHidden();
  await trip.click();
  await expect(trip).toHaveAttribute("aria-current", "page");
});
