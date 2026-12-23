import type { Track } from "./track";

type EventKind = "Departure" | "Arrival" | "Check-in" | "Check-out" | "";
export type TimelineEntry = {
  track: Track;
  event: EventKind;
  time: string;
  instant: number | null;
  ending: boolean;
};

export function rank(e: TimelineEntry) {
  if (e.time)
    return e.instant ?? Date.parse(e.track.date + "T" + e.time + "Z") / 1000;
  return (
    (!e.ending ? e.track.rank : null) ?? 1e12 + (e.track.createdEpoch ?? 0)
  );
}

// Display by each endpoint's calendar date, but order by its actual instant.
export function timelineForDay(tracks: Track[], day: string, filter = "all") {
  const entries: TimelineEntry[] = [];
  for (const track of tracks) {
    if (track.planningState === "wishlist") continue;
    if (filter !== "all" && track.status !== filter) continue;
    const flight = track.kind === "flight" && !!track.endDate,
      hotel = track.kind === "hotel" && !!track.endDate;
    if (track.date === day)
      entries.push({
        track,
        event: flight ? "Departure" : hotel ? "Check-in" : "",
        time: track.time,
        instant: track.startEpoch ?? null,
        ending: false,
      });
    if ((flight || hotel) && track.endDate === day)
      entries.push({
        track,
        event: flight ? "Arrival" : "Check-out",
        time: track.endTime,
        instant: track.endEpoch ?? null,
        ending: true,
      });
  }
  return entries.sort((a, b) => {
    if (a.track.rank != null || b.track.rank != null) {
      const delta = rank(a) - rank(b);
      if (delta) return delta;
    }
    if (Boolean(a.time) !== Boolean(b.time)) return a.time ? -1 : 1;
    const order =
      a.instant !== null && b.instant !== null
        ? a.instant - b.instant
        : a.time.localeCompare(b.time);
    return (
      order ||
      (a.track.createdEpoch ?? 0) - (b.track.createdEpoch ?? 0) ||
      a.track.id.localeCompare(b.track.id)
    );
  });
}

// Keep the two clock labels beside one card. If another plan falls between
// them, retain a small arrival marker in its actual chronological position.
export function timelineRows(entries: TimelineEntry[]) {
  return entries.flatMap((entry, i) => {
    const previous = entries[i - 1],
      next = entries[i + 1];
    if (
      entry.event === "Arrival" &&
      previous?.event === "Departure" &&
      previous.track.id === entry.track.id
    )
      return [];
    const paired =
      entry.event === "Departure" &&
      (entry.track.date !== entry.track.endDate ||
        (next?.event === "Arrival" && next.track.id === entry.track.id));
    return [{ ...entry, paired }];
  });
}
