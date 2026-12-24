import type { Destination } from "./places";
import type { Track } from "./track";
import { timelineForDay } from "./timeline";

function words(value: string) {
  return (
    " " +
    value
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim() +
    " "
  );
}

function destination(cities: Destination[], track: Track, ending: boolean) {
  const flight = track.kind === "flight";
  const zone = flight && ending ? track.endTimeZone : track.timeZone;
  const place = flight
    ? ending
      ? track.arrival
      : track.departure || track.location
    : track.location;
  const label = words(place);
  const named = cities.filter((c) => label.includes(words(c.city)));
  if (named.length === 1) return named[0];
  // Never assume two stops in the same time zone are the same city.
  const matching = (named.length ? named : cities).filter(
    (c) => c.timeZone === zone,
  );
  if (matching.length === 1 && (place.trim() || flight || track.placeId))
    return matching[0];
}

export function dailyCities(
  cities: Destination[],
  tracks: Track[],
  day: string,
) {
  if (cities.length <= 1) return cities;
  const visits = new Map<number, Destination>();
  function add(track: Track, ending = false) {
    const city = destination(cities, track, ending);
    if (city) visits.set(city.cityId, city);
  }
  // A stay already underway starts the day before any new visits.
  for (const track of tracks) {
    if (
      track.planningState !== "wishlist" &&
      track.kind === "hotel" &&
      track.hotelMode !== "rest" &&
      track.date &&
      track.date < day &&
      day <= track.endDate
    )
      add(track);
  }
  for (const { track, ending } of timelineForDay(tracks, day))
    add(track, ending);
  return [...visits.values()];
}
