import type { Track } from "./track";

type EventKind = "Departure" | "Arrival" | "Check-in" | "Check-out" | "";
export type TimelineEntry = {
  track: Track;
  event: EventKind;
  time: string;
  instant: number | null;
  ending: boolean;
};

// Display by each endpoint's calendar date, but order by its actual instant.
export function timelineForDay(tracks: Track[], day: string, filter = "all") {
  const entries: TimelineEntry[] = [];
  for (const track of tracks) {
    if (filter !== "all" && track.status !== filter) continue;
    const flight = track.kind === "flight",
      hotel = track.kind === "hotel";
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
