import { vi } from "vitest";
vi.mock("server-only", () => ({}));
import { parseMeteo } from "../../src/lib/server/open-meteo";
import { expect, test } from "vitest";
import {
  forecastUrl,
  parseForecast,
} from "../../src/lib/server/google-weather";
import { iconFor } from "../../src/features/trip/weather";
const part = {
  weatherCondition: { type: "LIGHT_SNOW", description: { text: "Light snow" } },
  precipitation: { probability: { percent: 45 } },
};
const day = {
  displayDate: { year: 2027, month: 1, day: 4 },
  minTemperature: { degrees: -8.1, unit: "CELSIUS" },
  maxTemperature: { degrees: 0, unit: "CELSIUS" },
  daytimeForecast: part,
  nighttimeForecast: {
    ...part,
    precipitation: { probability: { percent: 0 } },
  },
};
test("the first page covers the full ten-day local forecast in Celsius", () => {
  const url = forecastUrl({ latitude: 41.9, longitude: -87.6 });
  const params = new URL(url).searchParams;
  expect(Object.fromEntries(params)).toEqual({
    "location.latitude": "41.9",
    "location.longitude": "-87.6",
    days: "10",
    pageSize: "10",
    languageCode: "en",
    unitsSystem: "METRIC",
  });
});
test("Google display date and day/night probabilities stay separate, including zero", () => {
  const [d] = parseForecast([day]);
  expect(d).toMatchObject({
    date: "2027-01-04",
    low: -8,
    high: 0,
    periods: [
      { label: "Day", chance: 45, text: "Light snow" },
      { label: "Night", chance: 0 },
    ],
  });
  expect(iconFor(d.periods[0].type)).toBe("Snow");
});
test("full-day forecasts work without inventing precipitation or temperatures", () => {
  const [d] = parseForecast([
    {
      ...day,
      daytimeForecast: undefined,
      nighttimeForecast: undefined,
      fullDayForecast: { weatherCondition: part.weatherCondition },
    },
  ]);
  expect(d.periods[0].label).toBe("All day");
  expect(d.periods[0].chance).toBeUndefined();
  expect(
    parseForecast([
      { ...day, minTemperature: undefined },
      { ...day, maxTemperature: { unit: "FAHRENHEIT", degrees: 32 } },
      { ...day, displayDate: undefined },
    ]),
  ).toEqual([]);
});

test("Open-Meteo preserves local dates, freezing rain and zeroes without inventing missing readings", () => {
  const days = parseMeteo({
    time: ["2026-12-24", "2026-12-25", "2026-12-26"],
    temperature_2m_min: [null, -3, 0],
    temperature_2m_max: [3, 0, 2],
    weather_code: [0, 66, 85],
    precipitation_probability_max: [22, 0, null],
  });
  expect(days).toHaveLength(2);
  expect(days[0]).toMatchObject({
    date: "2026-12-25",
    low: -3,
    high: 0,
    periods: [{ label: "All day", text: "Freezing rain", chance: 0 }],
  });
  expect(days[1].periods[0].chance).toBeUndefined();
  expect(iconFor(days[1].periods[0].type)).toBe("Snow");
});
