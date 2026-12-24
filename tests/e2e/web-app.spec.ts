import { expect, test } from "@playwright/test";
import sharp from "sharp";

test("installation assets and the Me help sheet work without a session", async ({
  page,
  request,
}, info) => {
  await page.goto("/me");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
    "href",
    "/manifest.webmanifest",
  );
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({
    id: "/",
    scope: "/",
    start_url: "/trips",
    display: "standalone",
    theme_color: "#B9DFFF",
    background_color: "#ffffff",
  });
  expect(
    manifest.icons.map((icon: { purpose?: string }) => icon.purpose ?? "any"),
  ).toEqual(["any", "any", "maskable"]);
  const apple = await page
    .locator('link[rel="apple-touch-icon"]')
    .getAttribute("href");
  for (const [url, size] of [
    [manifest.icons[0].src, 192],
    [manifest.icons[1].src, 512],
    [manifest.icons[2].src, 512],
    [apple!, 180],
  ] as const) {
    const asset = await request.get(url);
    expect(await sharp(await asset.body()).metadata()).toMatchObject({
      width: size,
      height: size,
      format: "png",
    });
  }
  const trigger = page.getByRole("button", { name: "Add to Home Screen" });
  await trigger.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("iPhone · Safari");
  await expect(dialog).toContainText("Android · Chrome");
  if (process.env.PWA_SCREENSHOTS)
    await page.screenshot({
      path: "/tmp/install-" + info.project.name + ".png",
      scale: "css",
      animations: "disabled",
    });
  await page.evaluate(() =>
    window.dispatchEvent(
      Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
        prompt: async () => {
          document.title = "Prompt opened";
        },
      }),
    ),
  );
  await dialog.getByRole("button", { name: "Install Travel Agent" }).click();
  await expect(page).toHaveTitle("Prompt opened");
  await expect(dialog.getByText("Install Travel Agent")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(trigger).toBeFocused();
  await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  await expect(trigger).toBeHidden();
});
test("standalone launch requests sign-in and preserves input across connection loss", async ({
  page,
  context,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "standalone", { value: true }),
  );
  await page.goto("/trips");
  await expect(page.getByText(/existing UserID/)).toBeVisible();
  await page.getByRole("link", { name: "Sign in" }).click();
  const input = page.getByPlaceholder("Paste your private UserID");
  await input.fill("fictional-draft");
  await expect(page.getByText("Add to Home Screen")).toHaveCount(0);
  await context.setOffline(true);
  await expect(page.getByText(/You’re offline/)).toBeVisible();
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("button", { name: "Retry" })).toBeEnabled();
  await context.setOffline(false);
  await expect(page.getByText(/You’re offline/)).toBeHidden();
  await expect(input).toHaveValue("fictional-draft");
});
test("revoked trips disappear on resume and history restoration", async ({
  page,
}) => {
  let revoked = false;
  await page.route("**/api/trips/demo", (r) =>
    revoked
      ? r.fulfill({ status: 404, json: {} })
      : r.fulfill({
          json: {
            id: "demo",
            city: "Chicago",
            country: "United States",
            destinations: [],
            timeZone: "America/Chicago",
            startDate: "2027-03-02",
            endDate: "2027-03-02",
            travelers: ["A"],
            tracks: [],
          },
        }),
  );
  await page.goto("/trips/demo");
  await expect(page.getByRole("heading", { name: "Chicago" })).toBeAttached();
  revoked = true;

  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(page.getByText("Trip unavailable.")).toBeVisible();
  const restored = page.waitForEvent("load");
  await page.evaluate(() =>
    window.dispatchEvent(
      new PageTransitionEvent("pageshow", { persisted: true }),
    ),
  );
  await restored;
  await expect(page.getByText("Trip unavailable.")).toBeVisible();
});
