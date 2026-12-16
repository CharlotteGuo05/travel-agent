import { test, expect } from "vitest";
import { blankTrack, type Track } from "../../src/features/trip/track";
import { timelineForDay } from "../../src/features/trip/timeline";
import {
  dayPlan,
  mapStops,
  groups,
  mapsLink,
} from "../../src/features/map/stops";
const date = "2027-01-01",
  next = "2027-01-02";
const stop: Track = {
  ...blankTrack,
  date,
  id: "a",
  version: 1,
  time: "08:00",
  location: "A & B",
  placeId: "place-A",
};
const flight: Track = {
  ...stop,
  kind: "flight",
  departure: "ORD",
  arrival: "SFO",
  endTime: "10:00",
  endDate: date,
};
test("one card can have two airport stops, split by local date on overnight flights", () => {
  const stops = mapStops(timelineForDay([flight], date));
  expect(stops.map((s) => s.airport)).toEqual(["ORD", "SFO"]);
  expect(stops[1].placeId).toBe("");
  const overnight = { ...flight, endDate: next };
  expect(mapStops(timelineForDay([overnight], date))).toHaveLength(1);
  expect(mapStops(timelineForDay([overnight], next))[0].airport).toBe("SFO");
});
test("text-only entries stay off the map, hotel checkout uses its place and filters apply", () => {
  const hotel = {
    ...stop,
    id: "h",
    kind: "hotel",
    time: "12:00",
    endDate: next,
    endTime: "11:00",
  };
  const rows = timelineForDay([{ ...stop, placeId: "" }, hotel], date);
  expect(mapStops(rows).map((s) => s.kind)).toEqual(["hotel"]);
  expect(mapStops(timelineForDay([hotel], next))[0].event).toBe("Check-out");
  expect(mapStops(timelineForDay([hotel], next, "booked"))).toEqual([]);
  const params = new URL(mapsLink(mapStops(rows)[0])).searchParams;
  expect(params.get("query")).toBe("A & B");
  expect(params.get("query_place_id")).toBe("place-A");
});
test("untimed stops remain selectable and repeat visits share one pin", () => {
  const a = {
    ...mapStops(timelineForDay([stop], date))[0],
    address: "",
    lat: 0,
    lng: 0,
  };
  const b = { ...a, lat: 12 };
  const points = [a, { ...a, time: "", lat: 5 }, b, b, a];
  expect(groups(points).map((g) => g.length)).toEqual([2, 1, 2]);
  expect(mapStops(timelineForDay([flight], date)).map((s) => s.kind)).toEqual([
    "flight",
    "flight",
  ]);
});

test("hotels stay on the map throughout the booking without creating timeline events", () => {
  const hotel = {
    ...stop,
    kind: "hotel",
    endDate: "2027-01-05",
    endTime: "11:00",
  };
  expect(dayPlan([hotel], "2026-12-31").stops).toEqual([]);
  expect(dayPlan([hotel], date).stops.map((s) => s.event)).toEqual([
    "Check-in",
  ]);
  for (const day of [next, "2027-01-03", "2027-01-04"]) {
    const plan = dayPlan([hotel], day, "pending");
    expect(plan.events).toEqual([]);
    expect(plan.stops).toMatchObject([
      {
        kind: "hotel",
        placeId: hotel.placeId,
        event: "Hotel stay",
        time: "All day",
      },
    ]);
    expect(dayPlan([hotel], day, "booked").stops).toEqual([]);
    expect(dayPlan([{ ...hotel, placeId: "" }], day).stops).toEqual([]);
  }
  expect(dayPlan([hotel], hotel.endDate).stops.map((s) => s.event)).toEqual([
    "Check-out",
  ]);
  expect(dayPlan([hotel], "2027-01-06").stops).toEqual([]);
});
