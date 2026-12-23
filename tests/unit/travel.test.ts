import { test, expect, vi, afterEach } from "vitest";
import { blankTrack } from "../../src/features/trip/track";
import { dayPlan } from "../../src/features/map/stops";
import {
  routeBefore,
  fastest,
  margin,
  travelDuration,
} from "../../src/features/map/travel";
import { travelTimes } from "../../src/lib/server/routes";
vi.mock("server-only", () => ({}));
const day = "2027-01-05";
const end = Date.parse(day + "T17:30:00-06:00") / 1000;
const a = {
  ...blankTrack,
  id: "a",
  version: 1,
  date: day,
  time: "16:00",
  placeId: "museum",
  startEpoch: end - 5400,
  endEpoch: end,
};
const b = {
  ...a,
  id: "b",
  time: "18:00",
  startEpoch: end + 1800,
  placeId: "dinner",
};
const plan = dayPlan([a, b], day);
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});
test("Chicago buffer uses UTC seconds, not local clock subtraction", () => {
  expect(routeBefore(plan.events, plan.stops, 1)).toMatchObject({ gap: 1800 });
  expect(margin(1800, 2100)).toBe("5 min late");
  expect(margin(1800, 1200)).toBe("10 min to spare");
  expect(margin(1800, 1800)).toBe("Just in time");
  expect(margin(undefined, 2100)).toBe("");
  const open = dayPlan([{ ...a, endEpoch: undefined }, b], day);
  expect(routeBefore(open.events, open.stops, 1)).toMatchObject({
    gap: undefined,
  });
});
test("never bridges a missing stop, Anytime, or a flight", () => {
  const middle = {
    ...a,
    id: "c",
    time: "17:00",
    startEpoch: end - 1800,
    placeId: "",
  };
  const p = dayPlan([a, middle, b, { ...b, id: "d", time: "" }], day);
  expect([1, 2, 3].map((i) => routeBefore(p.events, p.stops, i))).toEqual([
    "missing",
    "missing",
    null,
  ]);
  const flight = {
    ...a,
    kind: "flight",
    departure: "ORD",
    arrival: "LAX",
    endTime: "17:30",
    endDate: day,
  };
  const f = dayPlan([flight, b], day);
  expect(routeBefore(f.events, f.stops, 1)).toBeNull();
  expect(routeBefore(f.events, f.stops, 2)).toMatchObject({
    from: { airport: "LAX" },
    gap: 1800,
  });
  const h = dayPlan([{ ...a, kind: "hotel", endDate: "2027-01-08" }, b], day);
  expect(routeBefore(h.events, h.stops, 1)).toMatchObject({ gap: undefined });
});
test("Routes API uses the saved endpoint and time, keeping errors separate from no route", async () => {
  vi.useFakeTimers();
  vi.setSystemTime((end - 3600) * 1000);
  vi.stubEnv("GOOGLE_ROUTES_API_KEY", "fixture");
  const api = vi.fn(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    if (body.travelMode === "TRANSIT") return Response.json({});
    if (body.travelMode === "DRIVE") return new Response(null, { status: 503 });
    return Response.json({ routes: [{ duration: "2100s" }] });
  });
  vi.stubGlobal("fetch", api);
  const [from, to] = plan.stops;
  expect(await travelTimes(from, to, new AbortController().signal)).toEqual({
    Walk: 2100,
    Transit: null,
    Drive: "error",
    issues: { Drive: "HTTP_503" },
  });
  expect(api).toHaveBeenCalledTimes(3);
  expect(JSON.parse(String(api.mock.calls[0][1].body))).toMatchObject({
    origin: { placeId: "museum" },
    destination: { placeId: "dinner" },
    departureTime: new Date(end * 1000).toISOString(),
  });
});
test("reuse the Places key and expose only known provider codes", async () => {
  vi.stubEnv("GOOGLE_ROUTES_API_KEY", "");
  vi.stubEnv("GOOGLE_PLACES_API_KEY", "test-places-key");
  const api = vi.fn(async (_url: string, init: RequestInit) => {
    const denied =
      new Headers(init.headers).get("X-Goog-Api-Key") === "test-places-key";
    return Response.json(
      {
        error: {
          message: "private provider message",
          details: [{ reason: "API_KEY_SERVICE_BLOCKED" }],
        },
      },
      { status: denied ? 403 : 401 },
    );
  });
  vi.stubGlobal("fetch", api);
  const [a, b] = plan.stops;
  const data = await travelTimes(a, b, new AbortController().signal);
  expect(new Headers(api.mock.calls[0][1].headers).get("X-Goog-Api-Key")).toBe(
    "test-places-key",
  );
  expect(data?.issues?.Walk).toBe("API_KEY_SERVICE_BLOCKED");
  expect(JSON.stringify(data)).not.toMatch(
    /test-places-key|private provider message/,
  );
});

test("travel times and buffers use hours above 60 minutes", () => {
  expect([59, 60, 61, 75, 120].map(travelDuration)).toEqual([
    "59 min",
    "60 min",
    "1 hr 1 min",
    "1 hr 15 min",
    "2 hr",
  ]);
  expect(margin(0, 4500)).toBe("1 hr 15 min late");
  expect(margin(8400, 1200)).toBe("2 hr to spare");
});

import { scheduleNote, legKey } from "../../src/features/map/travel";
import { placement, marker } from "../../src/features/trip/placement";
test("both legs and the flexible stay count between fixed anchors", () => {
  const start = { ...a, endEpoch: end };
  const finish = { ...b, startEpoch: end + 7200 };
  const pos = placement([start, finish], "x", {
    day,
    before: b.id,
    band: "Afternoon",
  });
  const x = {
    ...blankTrack,
    ...pos,
    date: day,
    id: "x",
    version: 1,
    placeId: "shop",
    estimatedMinutes: "90",
  };
  const { events, stops } = dayPlan([x, finish, start], day);
  expect(events.map((e) => e.track.id)).toEqual(["a", "x", "b"]);
  expect(marker(events[1])).toBe("Afternoon");
  expect(events[1].instant).toBeNull();
  const [first, last] = [1, 2].map((i) => {
    const leg = routeBefore(events, stops, i);
    if (!leg || leg === "missing") throw Error();
    return legKey(leg);
  });
  const times = { [first]: 720, [last]: 1500 };
  expect(scheduleNote(events, stops, 2, times)).toContain("7 min late");
  times[last] = 600;
  expect(scheduleNote(events, stops, 2, times)).toContain("8 min to spare");
  expect(scheduleNote(events, stops, 2, {})).toContain("Not enough");
  x.estimatedMinutes = "";
  expect(scheduleNote(events, stops, 2, times)).toContain("Not enough");
});

test("the fastest available mode wins until a traveler picks one", () => {
  const routes = { Walk: 1800, Transit: 900, Drive: 600 };
  expect(fastest(routes)).toBe("Drive");
  expect(fastest(routes, "Walk")).toBe("Walk");
  expect(fastest({ ...routes, Drive: "error" }, "Drive")).toBe("Transit");
  expect(
    fastest({ Walk: null, Transit: "error", Drive: null }),
  ).toBeUndefined();
});
