import { expect, test } from "vitest";
import {
  blankTrack,
  checkoutDay,
  wishlistGroups,
  restHotels,
  validateTrack,
  type Fields,
} from "../../src/features/trip/track";
const check = (patch: Partial<Fields>) =>
  validateTrack({ ...blankTrack, date: "2027-01-01", title: "Plan", ...patch });
test("undated times and invalid ranges", () => {
  expect(check({})).toEqual({});
  expect(check({ endTime: "10:00" })).toHaveProperty("time");
  expect(check({ time: "10:00", endTime: "09:00" })).toHaveProperty("endTime");
  expect(check({ date: "2027-02-01" })).toEqual({});
  expect(check({ date: "2027-02-29" })).toHaveProperty("date");
  expect(check({ kind: "hotel", endDate: "2027-01-01" })).toHaveProperty(
    "endDate",
  );
  expect(check({ kind: "hotel", endDate: "2027-01-03" })).toEqual({});
});
test("flights require local times and airport information", () => {
  const errors = check({ kind: "flight" });
  for (const key of [
    "airline",
    "flightNumber",
    "departure",
    "arrival",
    "time",
    "endTime",
    "endDate",
    "endTimeZone",
  ])
    expect(errors).toHaveProperty(key);
  expect(
    check({
      kind: "flight",
      airline: "Example",
      flightNumber: "101",
      departure: "AAA",
      arrival: "BBB",
      time: "16:00",
      timeZone: "Asia/Tokyo",
      endDate: "2027-01-01",
      endTime: "11:00",
      endTimeZone: "America/Los_Angeles",
    }),
  ).toEqual({});
});
test("activity categories match the itinerary picker", () => {
  expect(check({ activityType: "Shopping" })).toEqual({});
  expect(check({ activityType: "unknown" })).toHaveProperty("activityType");
});

test("default checkout uses the next calendar day even beyond the Trip", () => {
  expect(checkoutDay("2028-02-28")).toBe("2028-02-29");
  expect(checkoutDay("2027-12-31")).toBe("2028-01-01");
  expect(checkoutDay("2027-01-02")).toBe("2027-01-03");
});

test("wishlist accepts undated ideas independently of booking and validates duration", () => {
  for (const kind of ["flight", "hotel", "restaurant", "activity"]) {
    const idea = {
      kind,
      planningState: "wishlist",
      date: "",
      status: "booked",
    };
    expect(check(idea)).toEqual({});
    expect(check({ ...idea, time: "10:00" })).toHaveProperty("date");
    for (const estimatedMinutes of ["0", "-1", "2.5", "9999999999"])
      expect(check({ ...idea, estimatedMinutes })).toHaveProperty(
        "estimatedMinutes",
      );
  }
});
test("wishlist groups by type, then creation time, without changing input", () => {
  const items = ["activity", "hotel", "hotel", "flight"].map((kind, i) => ({
    ...blankTrack,
    kind,
    version: 1,
    id: String(i),
    createdEpoch: i,
    planningState: "wishlist",
  }));
  expect(
    wishlistGroups([...items, { ...items[0], planningState: "itinerary" }]).map(
      (g) => g.items.map((t) => t.id),
    ),
  ).toEqual([["3"], ["2", "1"], ["0"]]);
});

test("rest offers current hotels first, deduplicates stays and excludes rest stops", () => {
  const h = {
    ...blankTrack,
    kind: "hotel",
    id: "stay",
    title: "Park Hotel",
    placeId: "park",
    version: 1,
    date: "2027-04-01",
    endDate: "2027-04-04",
  };
  const list = restHotels(
    [
      {
        ...h,
        id: "wish",
        date: "",
        planningState: "wishlist",
        placeId: "other",
      },
      { ...h, id: "old", date: "2027-01-01", endDate: "2027-01-03" },
      { ...h, hotelMode: "rest", id: "rest", placeId: "third" },
      h,
    ],
    "2027-04-02",
  );
  expect(list.map((t) => t.id)).toEqual(["stay", "wish"]);
});
