import type { Track } from "../trip/track";
import { timelineForDay, type TimelineEntry } from "../trip/timeline";

export type Stop = {
  trackId: string;
  version: number;
  departure?: number | null;
  number: number;
  kind: string;
  name: string;
  time: string;
  event: string;
  placeId: string;
  airport: string;
};
export type Located = Stop & { lat: number; lng: number; address: string };

export function mapStops(entries: TimelineEntry[]): Stop[] {
  return entries.flatMap(({ track, event, time, ending }, i) => {
    const flight = track.kind === "flight";
    const code = ((ending ? track.arrival : track.departure) ?? "")
      .trim()
      .toUpperCase();
    const airport = flight && /^[A-Z]{3}$/.test(code) ? code : "";
    // A flight's location picker refers to departure only.
    const placeId = flight && (ending || airport) ? "" : track.placeId;
    if (!placeId && !airport) return [];
    return [
      {
        trackId: track.id,
        version: track.version,
        departure: ending
          ? track.endEpoch
          : flight || track.kind === "hotel"
            ? track.startEpoch
            : (track.endEpoch ?? track.startEpoch),
        number: i + 1,
        kind: track.kind,
        name: airport ? airport + " Airport" : track.location || track.title,
        time,
        event,
        placeId,
        airport,
      },
    ];
  });
}
export function dayPlan(tracks: Track[], day: string, filter = "all") {
  const events = timelineForDay(tracks, day, filter);
  const stops = mapStops(events);
  // The timeline already supplies both boundary days. A stay has no
  // scheduled event on the intervening days, but still belongs on the map.
  let nextNumber = events.length + 1;
  for (const track of tracks) {
    if (
      track.kind === "hotel" &&
      track.placeId &&
      track.date &&
      track.date < day &&
      day < track.endDate &&
      (filter === "all" || track.status === filter)
    ) {
      stops.push({
        trackId: track.id,
        version: track.version,
        number: nextNumber++,
        kind: track.kind,
        name: track.location || track.title,
        time: "All day",
        event: "Hotel stay",
        placeId: track.placeId,
        airport: "",
      });
    }
  }
  return { events, stops };
}
export function mapsLink(stop: Stop) {
  const query = new URLSearchParams({ api: "1", query: stop.name });
  if (stop.placeId) query.set("query_place_id", stop.placeId);
  return "https://www.google.com/maps/search/?" + query;
}
export function groups(stops: Located[]) {
  const points = new Map<string, Located[]>();
  for (const stop of stops) {
    const key = stop.lat + "," + stop.lng;
    const group = points.get(key) ?? [];
    group.push(stop);
    points.set(key, group);
  }
  return [...points.values()];
}
