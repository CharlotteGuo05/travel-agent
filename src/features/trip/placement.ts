import type { Track } from "./track";
import { rank, timelineForDay, type TimelineEntry } from "./timeline";

export const bands = [
  "Early morning",
  "Morning",
  "Noon",
  "Afternoon",
  "Evening",
  "Night",
];
export function marker(e: TimelineEntry) {
  if (!e.time) return e.track.band || "Anytime";
  const h = Number(e.time.slice(0, 2));
  return bands[
    h < 9 ? 0 : h < 12 ? 1 : h < 14 ? 2 : h < 18 ? 3 : h < 21 ? 4 : 5
  ];
}
export function eventKey(e: TimelineEntry) {
  return e.track.id + (e.ending ? "-end" : "");
}
export type Target = { day: string; before?: string; band?: string };
export function daySignature(tracks: Track[], day: string) {
  return timelineForDay(tracks, day)
    .map((e) => eventKey(e) + ":" + e.track.version)
    .join(",");
}
export function placement(tracks: Track[], id: string, target: Target) {
  const rows = timelineForDay(
    tracks.filter((t) => t.id !== id),
    target.day,
  );
  const at = target.before
    ? rows.findIndex((e) => eventKey(e) === target.before)
    : rows.length;
  if (at < 0) throw Error("The insertion point changed. Refresh the trip.");
  const prev = rows[at - 1],
    next = rows[at];
  const left = prev ? rank(prev) : null,
    right = next ? rank(next) : null;
  const order =
    left === null
      ? right === null
        ? 1e12
        : right - 1024
      : right === null
        ? left + 1024
        : (left + right) / 2;
  if ((left !== null && left >= order) || (right !== null && right <= order))
    throw Error("Choose a different gap between stops.");
  const hint = target.band ?? (prev ? marker(prev) : next ? marker(next) : "");
  return { rank: order, band: bands.includes(hint) ? hint : null };
}
