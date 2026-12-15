import { expect, test } from "vitest";
import {
  weatherForDay,
  condition,
  weatherUrl,
} from "../../src/features/trip/weather";
const data = {
  time: ["2026-12-24", "2026-12-25"],
  weather_code: [71, 0],
  temperature_2m_min: [-4.1, 0],
  temperature_2m_max: [0, 5.7],
};
test("forecast rows match local dates, preserve freezing temperatures and never invent missing data", () => {
  expect(weatherForDay(data, "2026-12-24")).toEqual({
    text: "Snow",
    low: -4,
    high: 0,
  });
  expect(weatherForDay(data, "2026-12-25")).toEqual({
    text: "Clear",
    low: 0,
    high: 6,
  });
  expect(weatherForDay(data, "2026-12-26")).toBeNull();
  expect(
    weatherForDay({ ...data, temperature_2m_max: [null] }, "2026-12-24"),
  ).toBeNull();
  expect(condition(1234)).toBeNull();
});
test("forecast URLs use city coordinates and zone without Trip or traveler identifiers", () => {
  const url = new URL(
    weatherUrl({
      city: "Chicago",
      timeZone: "America/Chicago",
      longitude: -87.6,
      latitude: 41.9,
      country: "United States",
      countryCode: "US",
      cityId: 123456,
      region: "IL",
    }),
  );
  expect(url.searchParams.get("timezone")).toBe("America/Chicago");
  expect(url.searchParams.get("forecast_days")).toBe("16");
  expect(url.searchParams.has("cityId")).toBe(false);
});
