import { test, expect } from "vitest";
import { timelineForDay, timelineRows } from "../../src/features/trip/timeline";
import { blankTrack, type Track } from "../../src/features/trip/track";
const day = "2027-01-01",
  next = "2027-01-02";
const flight: Track = {
  ...blankTrack,
  version: 1,
  id: "f",
  kind: "flight",
  date: day,
  endDate: day,
  time: "10:00",
  endTime: "09:00",
  startEpoch: 100,
  endEpoch: 200,
  status: "booked",
};
test("same-day flight sorts by instant even when arrival local time is earlier", () => {
  const events = timelineForDay([flight], day, "booked");
  expect(events.map((e) => [e.event, e.time])).toEqual([
    ["Departure", "10:00"],
    ["Arrival", "09:00"],
  ]);
  expect(events.every((e) => e.track === flight)).toBe(true);
  expect(timelineForDay([flight], day, "pending")).toEqual([]);
});
test("overnight and date-line flights use both local dates", () => {
  for (const [date, endDate] of [
    [day, next],
    [next, day],
  ]) {
    const tracks = [{ ...flight, date, endDate }];
    expect(timelineForDay(tracks, date).map((e) => e.event)).toEqual([
      "Departure",
    ]);
    expect(timelineForDay(tracks, endDate).map((e) => e.event)).toEqual([
      "Arrival",
    ]);
  }
});
test("hotel appears only at check-in and checkout, including missing checkout time", () => {
  const stay = {
    ...flight,
    kind: "hotel",
    endDate: "2027-01-03",
    endEpoch: null,
    endTime: "",
  };
  expect(timelineForDay([stay], day)[0].event).toBe("Check-in");
  expect(timelineForDay([stay], next)).toEqual([]);
  expect(timelineForDay([stay], stay.endDate)[0]).toMatchObject({
    event: "Check-out",
    time: "",
    track: stay,
  });
});
test("equal instants use creation order, untimed last, ordinary end times stay on one card", () => {
  const item = { ...flight, kind: "restaurant", createdEpoch: 2 };
  const tracks = [
    { ...item, id: "a", time: "", startEpoch: null },
    { ...item, id: "b" },
    { ...item, createdEpoch: 1, id: "c" },
  ];
  expect(timelineForDay(tracks, day).map((e) => e.track.id)).toEqual([
    "c",
    "b",
    "a",
  ]);
});

test("one flight card carries both local times unless another item interrupts the flight", () => {
  const rows = timelineRows(timelineForDay([flight], day));
  expect(rows).toHaveLength(1);
  expect(rows[0].paired).toBe(true);
  const other = { ...flight, id: "r", kind: "restaurant", startEpoch: 150 };
  expect(
    timelineRows(timelineForDay([other, flight], day)).map((r) => [
      r.event,
      r.paired,
    ]),
  ).toEqual([
    ["Departure", false],
    ["", false],
    ["Arrival", false],
  ]);
  const overnight = [{ ...flight, endDate: next }];
  expect(timelineRows(timelineForDay(overnight, day))[0].paired).toBe(true);
  expect(timelineRows(timelineForDay(overnight, next))[0].event).toBe(
    "Arrival",
  );
});

import { periods } from "../../src/features/trip/placement";
test("the three timeline periods split at noon and 18:00", () => {
  const rows = ["05:00", "11:59", "12:00", "17:59", "18:00", "23:59"].map(
    (time) => ({ ...timelineForDay([flight], day)[0], time }),
  );
  expect(periods(rows)).toEqual([
    "Morning",
    "Morning",
    "Afternoon",
    "Afternoon",
    "Evening",
    "Evening",
  ]);
});
