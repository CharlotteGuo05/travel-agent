import { blankTrack } from "./track";
import { timelineForDay, timelineRows } from "./timeline";

type Stop = {
  date: string;
  endDate: string | null;
  title: string;
  kind: string;
  location: string | null;
  departure: string | null;
  arrival: string | null;
  time: string | null;
  endTime: string | null;
  startEpoch: number | null;
  endEpoch: number | null;
};
export type PublicTrip = {
  id: string;
  city: string;
  startDate: string;
  endDate: string;
  timeZone: string;
  tracks: Stop[];
};
export function sharedRows(stops: Stop[], day: string) {
  const tracks = stops.map((stop, i) => ({
    ...blankTrack,
    ...stop,
    id: String(i),
    version: 1,
    createdEpoch: i,
    location: stop.location ?? "",
    departure: stop.departure ?? "",
    arrival: stop.arrival ?? "",
    endDate: stop.endDate ?? "",
    time: stop.time ?? "",
    endTime: stop.endTime ?? "",
  }));
  return timelineRows(timelineForDay(tracks, day));
}
