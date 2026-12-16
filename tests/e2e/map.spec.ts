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
    endDate: next,
    travelers: ["A"],
    emoji: "",
    tracks: [
      track,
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
        return true;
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
      SymbolPath: { FORWARD_CLOSED_ARROW: 1 },
      Polyline: class {
        line = document.createElement("span");
        setMap(map: Canvas | null) {
          this.line.dataset.arrow = "";
          if (map) map.host.append(this.line);
          else this.line.remove();
        }
      },
    };
    Object.assign(window, {
      google: { maps },
      enableMap: () => {
        fail = false;
      },
    });
  });
  await page.goto("/trips/demo?date=" + date);
  const map = page.getByRole("region", { name: "Trip map" });
  await expect(map.getByText("Map unavailable.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add to Trip" })).toBeEnabled();
  await page.evaluate(() =>
    (window as Window & { enableMap: () => void }).enableMap(),
  );
  await map.getByText("Retry map").click();
  await expect(map.locator(".trip-map-pin")).toHaveText(["1", "3"]);
  await expect(map.locator("[data-arrow]")).toHaveCount(1);
  await map.getByRole("button", { name: "Arrows" }).click();
  await expect(map.locator("[data-arrow]")).toHaveCount(0);
  await map.getByTitle("3. Pier").click();
  await expect(map.getByText("last street")).toBeVisible();
  await expect(
    map.getByRole("link", { name: "Open in Google Maps" }),
  ).toHaveAttribute("href", /query_place_id=last/);
  await page.getByLabel("Filter by booking status").selectOption("booked");
  await expect(map.locator(".trip-map-pin")).toHaveText(["1"]);
  await expect(map.getByText("last street")).toHaveCount(0);
  await page
    .getByRole("group", { name: "Trip days" })
    .getByRole("button")
    .last()
    .click();
  await expect(map.getByText("Add a location to see the map")).toBeVisible();
  await expect(map.locator(".trip-map-pin")).toHaveCount(0);
});
