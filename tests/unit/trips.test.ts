import { expect, test } from "vitest";
import {
  addMonths,
  groupTrips,
  localDay,
  status,
  validateTrip,
  type Trip,
} from "../../src/features/trip/model";

function trip(startDate: string, endDate = startDate): Trip {
  return {
    id: startDate,
    city: "City",
    country: "Country",
    startDate,
    endDate,
    timeZone: "UTC",
    emoji: "",
    owned: true,
    hasImage: false,
    travelers: [],
  };
}
test("inclusive calendar filters clamp month and leap boundaries", () => {
  expect(addMonths("2028-01-31", 1)).toBe("2028-02-29");
  expect(addMonths("2028-02-29", 12)).toBe("2029-02-28");
  expect(addMonths("2027-12-31", 3)).toBe("2028-03-31");
});
test("active first, future by departure, past by latest finish", () => {
  const now = new Date("2028-01-31T01:00Z");
  const ongoing = trip("2028-01-20", "2028-01-31"),
    today = trip("2028-01-31"),
    near = trip("2028-02-29"),
    far = trip("2028-03-01"),
    old = trip("2026-03-01"),
    recent = trip("2028-01-01");
  const list = [far, near, old, today, recent, ongoing];
  expect(groupTrips(list, "all", now)).toEqual({
    upcoming: [ongoing, today, near, far],
    past: [recent, old],
  });
  expect(groupTrips(list, "1", now)).toEqual({
    upcoming: [ongoing, today, near],
    past: [],
  });
});
test("destination midnight and DST do not skew countdowns", () => {
  const now = new Date("2027-03-14T05:00Z");
  const t = trip("2027-03-14", "2027-03-16");
  expect(status(t, localDay("America/Los_Angeles", now))).toBe("In 1 day");
  expect(status(t, localDay("Asia/Tokyo", now))).toBe("Today");
  expect(status(t, "2027-03-15")).toBe("In progress");
  expect(status(t, "2027-03-17")).toBe("Completed");
  expect(status(trip("2027-03-16"), "2027-03-14")).toBe("In 2 days");
});
test("reject invalid locations, dates, zones and covers but allow day trips", () => {
  const t = trip("2028-02-29");
  expect(validateTrip({ ...t, emoji: "🇯🇵" })).toBeNull();
  for (const patch of [
    { city: "  " },
    { country: "" },
    { timeZone: "Invalid/Zone" },
    { emoji: "xy" },
    { endDate: "2028-02-28" },
    { startDate: "2027-02-29" },
  ]) {
    expect(validateTrip({ ...t, ...patch })).toBeTruthy();
  }
});
