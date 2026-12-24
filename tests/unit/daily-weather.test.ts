import { test, expect } from "vitest";
import { blankTrack } from "../../src/features/trip/track";
import { dailyCities } from "../../src/features/trip/daily-weather";
const day = "2027-01-01",
  next = "2027-01-02",
  last = "2027-01-03";
const chicago = {
  cityId: 1,
  city: "Chicago",
  timeZone: "America/Chicago",
  region: "IL",
  country: "United States",
  countryCode: "US",
  latitude: 41,
  longitude: -87,
};
const ny = {
  ...chicago,
  cityId: 2,
  city: "New York",
  timeZone: "America/New_York",
};
const cities = [ny, chicago];
const flight = {
  ...blankTrack,
  id: "f",
  version: 1,
  kind: "flight",
  date: day,
  endDate: day,
  departure: "ORD",
  arrival: "JFK",
  timeZone: chicago.timeZone,
  endTimeZone: ny.timeZone,
  time: "10:00",
  endTime: "13:00",
};
test("same-day endpoints follow visit order, ignoring wishlist and duplicate stops", () => {
  expect(
    dailyCities(cities, [{ ...flight, planningState: "wishlist" }], day),
  ).toEqual([]);
  expect(
    dailyCities(
      cities,
      [
        flight,
        {
          ...blankTrack,
          id: "a",
          version: 1,
          date: day,
          location: "Museum, New York, NY",
        },
      ],
      day,
    ),
  ).toEqual([chicago, ny]);
});
test("overnight flight endpoints use their own dates", () => {
  const tracks = [{ ...flight, endDate: next }];
  expect(dailyCities(cities, tracks, day)).toEqual([chicago]);
  expect(dailyCities(cities, tracks, next)).toEqual([ny]);
});
test("stay covers intervening nights and checkout, rest is a single visit", () => {
  const hotel = {
    ...blankTrack,
    id: "h",
    version: 1,
    kind: "hotel",
    location: "Chicago, IL",
    date: day,
    endDate: last,
  };
  for (const date of [day, next, last])
    expect(dailyCities(cities, [hotel], date)).toEqual([chicago]);
  expect(
    dailyCities(cities, [{ ...hotel, hotelMode: "rest", endDate: "" }], next),
  ).toEqual([]);
  expect(
    dailyCities(cities, [{ ...hotel, hotelMode: "rest", endDate: "" }], day),
  ).toEqual([chicago]);
});
test("same-zone cities require a clear place match, single-city days need no selection", () => {
  const boston = { ...ny, city: "Boston", cityId: 3 };
  const visit = {
    ...blankTrack,
    id: "a",
    version: 1,
    date: day,
    timeZone: ny.timeZone,
    location: "Museum",
  };
  expect(dailyCities([ny, boston], [visit], day)).toEqual([]);
  expect(
    dailyCities(
      [ny, boston],
      [{ ...visit, location: "Museum, Boston, MA" }],
      day,
    ),
  ).toEqual([boston]);
  expect(dailyCities([ny], [], day)).toEqual([ny]);
});
