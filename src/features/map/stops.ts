import type { TimelineEntry } from "../trip/timeline";

export type Stop = {
  number: number;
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
        number: i + 1,
        name: airport ? airport + " Airport" : track.location || track.title,
        time,
        event,
        placeId,
        airport,
      },
    ];
  });
}
export function mapsLink(stop: Stop) {
  const query = new URLSearchParams({ api: "1", query: stop.name });
  if (stop.placeId) query.set("query_place_id", stop.placeId);
  return "https://www.google.com/maps/search/?" + query;
}
export function segments(stops: Located[]) {
  const timed = stops.filter((stop) => stop.time);
  return timed.flatMap((from, i) => {
    const to = timed[i + 1];
    return to && (from.lat !== to.lat || from.lng !== to.lng)
      ? [{ from, to }]
      : [];
  });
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
