export type Destination = {
  cityId: number;
  city: string;
  country: string;
  countryCode: string;
  region: string;
  latitude: number;
  longitude: number;
  timeZone: string;
};
export type RouteSummary = {
  city: string;
  country: string;
  destinations?: Destination[];
};
export function cityNames(trip: RouteSummary) {
  return trip.destinations?.length
    ? trip.destinations.map((stop) => stop.city).join(" → ")
    : trip.city || "Untitled Trip";
}
export function countryNames(trip: RouteSummary) {
  return trip.destinations?.length
    ? [...new Set(trip.destinations.map((stop) => stop.country))].join(", ")
    : trip.country;
}
