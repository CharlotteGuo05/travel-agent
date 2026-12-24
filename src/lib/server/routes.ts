import { serverSetting } from "./environment";
import "server-only";
import type { Stop } from "../../features/map/stops";
import { modes, type Mode, type Estimates } from "../../features/map/travel";

function waypoint(s: Stop) {
  return s.airport
    ? { address: s.airport + " airport" }
    : { placeId: s.placeId };
}

// Never relay provider messages, request bodies, or credentials to the client or logs.
const reasons = new Set([
  "SERVICE_DISABLED",
  "API_KEY_SERVICE_BLOCKED",
  "API_KEY_INVALID",
  "API_KEY_IP_ADDRESS_BLOCKED",
  "API_KEY_HTTP_REFERRER_BLOCKED",
  "BILLING_DISABLED",
  "ACCESS_DENIED",
  "RATE_LIMIT_EXCEEDED",
  "QUOTA_EXCEEDED",
]);
async function providerIssue(res: Response) {
  const body = await res.json().catch(() => null);
  const details = body?.error?.details;
  const reason = Array.isArray(details)
    ? details.find((d) => reasons.has(d?.reason))?.reason
    : undefined;
  if (reason) return String(reason);
  return "HTTP_" + res.status;
}

async function duration(
  key: string,
  a: Stop,
  b: Stop,
  mode: Mode,
  signal: AbortSignal,
  issues: Partial<Record<Mode, string>>,
): Promise<Estimates[Mode]> {
  function fail(code: string) {
    issues[mode] = code;
    return "error" as const;
  }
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
    if (!res.ok) return fail(await providerIssue(res));
    const data = await res.json();
    if (
      !data ||
      typeof data !== "object" ||
      (data.routes != null && !Array.isArray(data.routes))
    )
      return fail("INVALID_RESPONSE");
    if (!data.routes?.length) return null;
    const raw = data.routes[0]?.duration;
    if (typeof raw !== "string" || !/^\d+(\.\d+)?s$/.test(raw))
      return fail("INVALID_RESPONSE");
    const seconds = Number(raw.slice(0, -1));
    return seconds > 0 && Number.isFinite(seconds) ? seconds : null;
  } catch (error) {
    return fail(
      error instanceof Error && error.name === "TimeoutError"
        ? "TIMEOUT"
        : "NETWORK",
    );
  }
}
export async function travelTimes(a: Stop, b: Stop, signal: AbortSignal) {
  const key =
    serverSetting("GOOGLE_ROUTES_API_KEY")?.trim() ||
    serverSetting("GOOGLE_PLACES_API_KEY")?.trim();
  if (!key) return null;
  const issues: Partial<Record<Mode, string>> = {};
  const [Walk, Transit, Drive] = await Promise.all(
    modes.map((mode) => duration(key, a, b, mode, signal, issues)),
  );
  if (Object.keys(issues).length) {
    if (process.env.NODE_ENV === "development" && !signal.aborted)
      console.warn(
        "[routes] Google Routes API",
        serverSetting("GOOGLE_ROUTES_API_KEY")?.trim()
          ? "GOOGLE_ROUTES_API_KEY"
          : "GOOGLE_PLACES_API_KEY",
        issues,
      );
    return { Walk, Transit, Drive, issues };
  }
  return { Walk, Transit, Drive };
}
