import { test, expect } from "@playwright/test";
import { blankTrack } from "../../src/features/trip/track";

test("daily map retries independently, follows filters and opens the selected stop", async ({
  page,
}) => {
  const date = "2027-01-01",
    next = "2027-01-02";
  const track = {
    ...blankTrack,
    date,
    version: 1,
    time: "09:00",
    location: "Harbor",
    title: "Morning",
    id: "one",
    placeId: "first",
  };
  const trip = {
    id: "demo",
    owned: true,
    city: "",
    country: "",
    destinations: [],
    timeZone: "UTC",
    startDate: date,
    endDate: "2027-01-05",
    travelers: ["A"],
    emoji: "",
    tracks: [
      track,
      {
        ...track,
        kind: "hotel",
        date: next,
        endDate: "2027-01-04",
        endTime: "11:00",
        id: "stay",
        placeId: "inn",
        location: "Harbor Inn",
        title: "Hotel",
        status: "booked",
      },
      {
        ...track,
        id: "two",
        time: "10:00",
        placeId: "",
        location: "Typed",
        title: "Text only",
      },
      {
        ...track,
        id: "three",
        kind: "restaurant",
        placeId: "last",
        time: "11:00",
        status: "booked",
        location: "Pier",
        title: "Lunch",
      },
    ],
  };
  await page.route("**/api/trips/demo", (r) => r.fulfill({ json: trip }));
  await page.addInitScript(() => {
    let fail = true;
    class Place {
      id: string;
      constructor({ id }: { id: string }) {
        this.id = id;
      }
      get location() {
        return { lat: () => (this.id === "first" ? 10 : 11), lng: () => 20 };
      }
      get formattedAddress() {
        return this.id + " street";
      }
      async fetchFields() {
        if (fail) throw Error("offline");
      }
    }
    class Canvas {
      constructor(public host: HTMLElement) {}
      fitBounds() {
        const viewport = this.host.parentElement!;
        this.host.dataset.fitHeight = String(viewport.clientHeight);
        this.host.dataset.fitCount = String(
          Number(this.host.dataset.fitCount ?? 0) + 1,
        );
      }
      setZoom() {
        return true;
      }
      setCenter() {
        return true;
      }
    }
    const maps = {
      importLibrary: async () => ({}),
      Map: Canvas,
      LatLngBounds: class {
        extend() {
          return true;
        }
      },
      marker: {
        AdvancedMarkerElement: class {
          constructor({ map, title }: { map: Canvas; title: string }) {
            const button = document.createElement("button");
            button.title = title;
            button.onclick = () => button.dispatchEvent(new Event("gmp-click"));
            Object.defineProperty(button, "map", {
              set: () => button.remove(),
            });
            map.host.append(button);
            return button;
          }
        },
      },
      places: { Place },
    };
    Object.assign(window, { google: { maps } });
    window.addEventListener("maps-online", () => {
      fail = false;
    });
  });
  await page.route("**/api/trips/demo/routes", (r) =>
    r.fulfill({ json: { Walk: 900, Transit: 600, Drive: 300 } }),
  );
  await page.goto("/trips/demo?date=" + date);
  const map = page.getByRole("region", { name: "Trip map" });
  await expect(map.getByText("Map unavailable.")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Add to Itinerary" }),
  ).toBeEnabled();
  await page.evaluate(() => window.dispatchEvent(new Event("maps-online")));
  await map.getByText("Retry map").click();
  await expect(map.locator(".trip-map-pin")).toHaveText(["", ""]);
  await expect(map.locator('[data-kind="activity"]')).toHaveCount(1);
  await expect(map.locator('[data-kind="restaurant"]')).toHaveCount(1);
  await expect(map.getByText("Arrows")).toHaveCount(0);
  const canvas = map.locator(".map-canvas");
  const initial = await canvas.evaluate((el) =>
    el.getBoundingClientRect().toJSON(),
  );
  const days = page
    .getByRole("group", { name: "Trip days" })
    .getByRole("button");
  await days.nth(1).click();
  await expect(map.getByTitle("Check-in · Harbor Inn")).toBeVisible();
  const fits = await canvas.getAttribute("data-fit-count");
  await days.first().click();
  await expect(map.locator(".trip-map-pin")).toHaveCount(2);
  await expect(canvas).toHaveAttribute(
    "data-fit-count",
    String(Number(fits) + 1),
  );
  await expect(canvas).toHaveAttribute(
    "data-fit-height",
    String(Math.round(initial.height)),
  );
  await map.getByTitle("restaurant · Pier").click();
  await expect(map.locator(".map-details")).toBeVisible();
  // Read both rectangles in one layout pass after React opens the sheet.
  const { current, sheet } = await map.evaluate((el) => {
    const rect = (selector: string) =>
      el.querySelector(selector)!.getBoundingClientRect().toJSON();
    return { current: rect(".map-canvas"), sheet: rect(".map-details") };
  });
  expect(current.width).toBe(initial.width);
  expect(current.y).toBe(initial.y);
  if (await page.evaluate(() => matchMedia("(min-width: 960px)").matches)) {
    expect(sheet.bottom).toBeCloseTo(initial.bottom, 0);
    expect(sheet.top - current.bottom).toBeCloseTo(8, 0);
  } else {
    expect(current.height).toBe(initial.height);
  }
  await expect(map.getByText("last street")).toBeVisible();
  await expect(
    map.getByRole("link", { name: "Open in Google Maps" }),
  ).toHaveAttribute("href", /query_place_id=last/);
  const travel = map.getByRole("button", { name: "Travel to" });
  const booked = page.locator(".trip-timeline .booked").first();
  for (const property of ["background-color", "color"]) {
    await expect(travel).toHaveCSS(
      property,
      await booked.evaluate(
        (el, key) => getComputedStyle(el).getPropertyValue(key),
        property,
      ),
    );
  }
  await travel.click();
  await expect(map.getByText("Select another pin on the map.")).toBeVisible();
  await map.getByTitle("activity · Harbor").click();
  await map.getByRole("button", { name: /Drive/ }).click();
  const link = map.getByRole("link", { name: "Directions" });
  await expect(link).toHaveAttribute(
    "href",
    /travelmode=driving.*origin_place_id=last.*destination_place_id=first/,
  );
  await map.getByRole("button", { name: "Close stop details" }).click();
  await expect(link).toHaveCount(0);
  await expect
    .poll(() => canvas.evaluate((el) => el.getBoundingClientRect().height))
    .toBe(initial.height);
  await map.getByTitle("restaurant · Pier").click();
  await page.getByLabel("Filter by booking status").selectOption("booked");
  await expect(map.locator(".trip-map-pin")).toHaveCount(1);
  await expect(map.getByText("last street")).toHaveCount(0);
  await days.nth(1).click();
  await expect(map.getByTitle("Check-in · Harbor Inn")).toBeVisible();
  await days.nth(2).click();
  await map.getByTitle("Hotel stay · Harbor Inn").click();
  await expect(map.getByRole("button", { name: "Travel to" })).toBeDisabled();
  await expect(map.getByText("Hotel stay · All day")).toBeVisible();
  await expect(map.locator('[data-kind="hotel"]')).toHaveCount(1);
  await expect(page.getByText("No matching plans")).toBeVisible();
  await days.nth(3).click();
  await expect(map.getByTitle("Check-out · Harbor Inn")).toBeVisible();
  await page
    .getByRole("group", { name: "Trip days" })
    .getByRole("button")
    .last()
    .click();
  await expect(map.getByText("Add a location to see the map")).toBeVisible();
  await expect(map.locator(".trip-map-pin")).toHaveCount(0);
});
