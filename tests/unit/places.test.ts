import { expect, test } from "vitest";
import {
  searchCities,
  resolveDestinations,
  countries,
} from "../../src/lib/server/places";
import { cityNames, countryNames } from "../../src/features/trip/places";

test("country scopes, aliases, region, city coordinates and time zone", () => {
  expect(countries()).toContainEqual({ code: "JP", name: "Japan" });
  expect(searchCities("CN", "广州")[0]).toMatchObject({
    city: "Guangzhou",
    timeZone: "Asia/Shanghai",
  });
  expect(searchCities("", "Seoul")[0]).toMatchObject({
    countryCode: "KR",
    timeZone: "Asia/Seoul",
  });
  const cities = searchCities("US", "Denver");
  expect(cities[0]).toMatchObject({
    cityId: 5419384,
    region: "CO",
    timeZone: "America/Denver",
  });
  expect(
    cities.some((c) => c.region === "NC" && c.timeZone === "America/New_York"),
  ).toBe(true);
});
test("rebuild locations from IDs and reject bogus country, city or timezone", () => {
  const osaka = { cityId: 1853909, countryCode: "JP", timeZone: "Asia/Tokyo" };
  const destinations = resolveDestinations([{ ...osaka, latitude: 0 }])!;
  expect(destinations[0].latitude).toBeGreaterThan(30);
  for (const patch of [
    { countryCode: "KR" },
    { cityId: -1 },
    { timeZone: "Fake/Zone" },
  ]) {
    expect(resolveDestinations([osaka, { ...osaka, ...patch }])).toBeNull();
  }
  expect(resolveDestinations([])).toBeNull();
  const legacy = { city: "Osaka", country: "Japan", destinations: [] };
  expect(cityNames(legacy)).toBe("Osaka");
  expect(countryNames(legacy)).toBe("Japan");
});
