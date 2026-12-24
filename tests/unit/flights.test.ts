import { vi } from "vitest";
vi.mock("server-only", () => ({}));
import { test, expect } from "vitest";
import { flightOptions } from "../../src/lib/server/flight-import";
import { safeLink } from "../../src/features/trip/booking";
test("import only matching local departures and retain next-day arrival", () => {
  const flight = {
    number: "XX 101",
    airline: { name: "Example" },
    departure: {
      airport: { iata: "ORD", timeZone: "America/Chicago" },
      scheduledTime: { local: "2027-01-02 22:00-06:00" },
    },
    arrival: {
      airport: { iata: "LHR", timeZone: "Europe/London" },
      scheduledTime: { local: "2027-01-03 12:00+00:00" },
    },
  };
  expect(flightOptions([flight], "2027-01-03", "XX101")).toEqual([]);
  expect(flightOptions([flight], "2027-01-02", "XX101")[0]).toMatchObject({
    endDate: "2027-01-03",
    time: "22:00",
    endTimeZone: "Europe/London",
  });
});
test("private links must be HTTPS", () => {
  expect(safeLink("https://example.org/ticket")).toBe(true);
  expect(safeLink("javascript:alert(1)")).toBe(false);
  expect(safeLink("https://user:pass@example.org")).toBe(false);
});
