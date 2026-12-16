import "server-only";
import type { Stop } from "../../features/map/stops";
import { modes, type Mode, type Estimates } from "../../features/map/travel";

function waypoint(s: Stop) {
  return s.airport
    ? { address: s.airport + " airport" }
    : { placeId: s.placeId };
}

async function duration(
  key: string,
  a: Stop,
  b: Stop,
  mode: Mode,
  signal: AbortSignal,
): Promise<Estimates[Mode]> {
  const offset = a.departure == null ? null : a.departure - Date.now() / 1000;
  const transit = mode === "Transit";
  if (
    transit &&
    offset != null &&
    (offset < -7 * 86400 || offset > 100 * 86400)
  )
    return null;
  const departureTime =
    a.departure != null && (transit || (offset ?? 0) > 10)
      ? new Date(a.departure * 1000).toISOString()
      : undefined;
  try {
    const res = await fetch(
      "https://routes.googleapis.com/directions/v2:computeRoutes",
      {
        method: "POST",
        cache: "no-store",
        signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": key,
          "X-Goog-FieldMask": "routes.duration",
        },
        body: JSON.stringify({
          origin: waypoint(a),
          destination: waypoint(b),
          travelMode: mode.toUpperCase(),
          departureTime,
          routingPreference: mode === "Drive" ? "TRAFFIC_AWARE" : undefined,
        }),
      },
    );
    if (!res.ok) return "error";
    const data = await res.json();
    if (!data.routes?.length) return null;
    const raw = data.routes[0]?.duration;
    if (typeof raw !== "string" || !/^\d+(\.\d+)?s$/.test(raw)) return "error";
    const seconds = Number(raw.slice(0, -1));
    return seconds > 0 && Number.isFinite(seconds) ? seconds : null;
  } catch {
    return "error";
  }
}
export async function travelTimes(a: Stop, b: Stop, signal: AbortSignal) {
  const key =
    process.env.GOOGLE_ROUTES_API_KEY?.trim() ||
    process.env.GOOGLE_PLACES_API_KEY?.trim();
  if (!key) return null;
  const [Walk, Transit, Drive] = await Promise.all(
    modes.map((mode) => duration(key, a, b, mode, signal)),
  );
  return { Walk, Transit, Drive };
}
