import { expect, test } from "vitest";
import {
  blankTrack,
  checkoutDay,
  validateTrack,
  type Fields,
} from "../../src/features/trip/track";
const check = (patch: Partial<Fields>) =>
  validateTrack(
    { ...blankTrack, date: "2027-01-01", title: "Plan", ...patch },
    "2027-01-01",
    "2027-01-04",
  );
test("undated times and invalid ranges", () => {
  expect(check({})).toEqual({});
  expect(check({ endTime: "10:00" })).toHaveProperty("time");
  expect(check({ time: "10:00", endTime: "09:00" })).toHaveProperty("endTime");
  expect(check({ date: "2027-02-01" })).toHaveProperty("date");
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

test("default checkout uses the next calendar day within the Trip", () => {
  expect(checkoutDay("2028-02-28", "2028-03-01")).toBe("2028-02-29");
  expect(checkoutDay("2027-12-31", "2028-01-01")).toBe("2028-01-01");
  expect(checkoutDay("2027-01-02", "2027-01-02")).toBe("");
});
