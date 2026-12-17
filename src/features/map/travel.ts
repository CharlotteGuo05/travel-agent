import type { TimelineEntry } from "../trip/timeline";
import type { Located, Stop } from "./stops";

export const modes = ["Walk", "Transit", "Drive"] as const;
export type Mode = (typeof modes)[number];
export type Estimates = Record<Mode, number | null | "error">;
export type Leg = { from: Stop; to: Stop; gap?: number };

export function routeBefore(
  events: TimelineEntry[],
  stops: Stop[],
  index: number,
): Leg | "missing" | null {
  const a = events[index - 1],
    b = events[index];
  if (
    !a?.time ||
    !b?.time ||
    a.track.id === b.track.id ||
    a.event === "Departure" ||
    b.event === "Arrival"
  )
    return null;
  const from = stops.find((s) => s.number === index),
    to = stops.find((s) => s.number === index + 1);
  if (!from || !to) return "missing";
  if (from.airport ? from.airport === to.airport : from.placeId === to.placeId)
    return null;
  // A check-in is not a stay ending on the checkout date.
  const end = a.ending
    ? a.instant
    : a.track.kind === "hotel"
      ? null
      : a.track.endEpoch;
  return {
    from,
    to,
    gap: end != null && b.instant != null ? b.instant - end : undefined,
  };
}
export function travelDuration(minutes: number) {
  if (minutes <= 60) return minutes + " min";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours + " hr" + (rest ? " " + rest + " min" : "");
}
export function margin(gap: number | undefined, seconds: number) {
  if (gap == null) return "";
  const remaining = gap - seconds;
  if (remaining < 0)
    return travelDuration(Math.ceil(-remaining / 60)) + " late";
  if (remaining < 60) return "Just in time";
  return travelDuration(Math.floor(remaining / 60)) + " to spare";
}
export function directions(from: Located, to: Located, mode: Mode) {
  const params = new URLSearchParams({
    api: "1",
    travelmode: { Walk: "walking", Transit: "transit", Drive: "driving" }[mode],
  });
  for (const [key, point] of [
    ["origin", from],
    ["destination", to],
  ] as const) {
    params.set(key, point.lat + "," + point.lng);
    if (point.placeId) params.set(key + "_place_id", point.placeId);
  }
  return "https://www.google.com/maps/dir/?" + params;
}
export function endpoint(stop: Stop) {
  return { id: stop.trackId, version: stop.version, event: stop.event };
}
