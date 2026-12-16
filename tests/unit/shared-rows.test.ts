import { test, expect } from "vitest";
import { sharedRows } from "../../src/features/trip/shared-rows";
const stop = {
  date: "2027-04-01",
  endDate: "2027-04-02",
  kind: "flight",
  title: "Flight",
  location: null,
  departure: "STL",
  arrival: "SEA",
  time: "23:00",
  endTime: "01:00",
  startEpoch: 100,
  endEpoch: 200,
};
test("public timeline preserves paired flights and arrival times", () => {
  expect(sharedRows([stop], stop.date)).toMatchObject([
    { event: "Departure", paired: true },
  ]);
  expect(sharedRows([stop], stop.endDate)).toMatchObject([
    { event: "Arrival", time: "01:00" },
  ]);
  expect(sharedRows([{ ...stop, endDate: stop.date }], stop.date)).toHaveLength(
    1,
  );
});
test("public timeline renders checkout and handles untimed activities", () => {
  const hotel = { ...stop, kind: "hotel" };
  expect(sharedRows([hotel], stop.endDate)[0].event).toBe("Check-out");
  expect(
    sharedRows(
      [{ ...stop, kind: "activity", time: null, endDate: null }, hotel],
      stop.date,
    ).map((r) => r.time),
  ).toEqual(["23:00", ""]);
});
