import { validDate } from "./model";

export const kinds = [
  "Activity",
  "Flight",
  "Hotel",
  "Restaurant",
  "Reservation",
];
export const activityTypes = [
  "Sightseeing",
  "Entertainment",
  "Shopping",
  "Transportation",
  "Other",
];
export const blankTrack = {
  kind: "activity",
  hotelMode: "",
  title: "",
  status: "pending",
  planningState: "itinerary",
  estimatedMinutes: "",
  date: "",
  time: "",
  timeZone: "UTC",
  endDate: "",
  endTime: "",
  endTimeZone: "",
  location: "",
  activityType: "",
  placeId: "",
  notes: "",
  bring: "",
  airline: "",
  flightNumber: "",
  departure: "",
  arrival: "",
};
export type Fields = typeof blankTrack;
export type Track = Fields & {
  id: string;
  version: number;
  startEpoch?: number | null;
  endEpoch?: number | null;
  createdEpoch?: number;
  rank?: number | null;
  band?: string | null;
  savedDay?: string | null;
};
export type Problems = Partial<Record<keyof Fields, string>>;

function validZone(value: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return value === "UTC" || /^[A-Za-z_]+\/[a-zA-Z0-9_+/-]+$/.test(value);
  } catch {
    return false;
  }
}
export function checkoutDay(day: string) {
  if (!validDate(day) || day === "9999-12-31") return "";
  return new Date(Date.parse(day) + 86400000).toISOString().slice(0, 10);
}
export function validateTrack(values: Fields) {
  const errors: Problems = {};
  const flight = values.kind === "flight",
    hotel = values.kind === "hotel";
  if (!kinds.some((k) => k.toLowerCase() === values.kind))
    errors.kind = "Choose a type.";
  if (values.activityType && !activityTypes.includes(values.activityType))
    errors.activityType = "Choose an activity type.";
  if (!["pending", "booked"].includes(values.status))
    errors.status = "Choose a status.";
  for (const field of Object.keys(blankTrack) as (keyof Fields)[]) {
    const max =
      field === "placeId"
        ? 1024
        : field === "notes" || field === "bring"
          ? 4000
          : 250;
    if (values[field].length > max)
      errors[field] = "Use at most " + max + " characters.";
  }
  if (!values.title.trim()) errors.title = "Enter a name.";
  if (!["itinerary", "wishlist"].includes(values.planningState))
    errors.planningState = "Choose where to save.";
  if (
    values.estimatedMinutes &&
    (!/^[1-9]\d{0,9}$/.test(values.estimatedMinutes) ||
      Number(values.estimatedMinutes) > 2147483647)
  )
    errors.estimatedMinutes = "Enter a positive duration in minutes.";
  if (!validZone(values.timeZone))
    errors.timeZone = "Choose a valid time zone.";
  if (values.hotelMode && (!hotel || values.hotelMode !== "rest"))
    errors.hotelMode = "Invalid hotel option.";
  if (hotel && values.hotelMode === "rest") {
    if (values.time || values.endTime || values.endDate)
      errors.time = "Use estimated duration for a rest.";
    if (
      values.planningState === "itinerary"
        ? !validDate(values.date)
        : !!values.date
    )
      errors.date = "Check the rest date.";
    return errors;
  }
  if (values.planningState === "wishlist") {
    if (values.date || values.endDate || values.time || values.endTime)
      errors.date = "Wishlist items are unscheduled.";
    return errors;
  }
  if (!validDate(values.date)) errors.date = "Choose a valid date.";
  if (
    (flight || hotel) &&
    !values.time &&
    !values.endTime &&
    !values.endDate &&
    "rank" in values &&
    values.rank != null
  )
    return errors;
  if (flight || hotel || values.endDate) {
    if (!validDate(values.endDate)) errors.endDate = "Choose a valid date.";
    else if (!flight && values.endDate < values.date)
      errors.endDate = "End before start.";
    else if (hotel && values.endDate === values.date)
      errors.endDate = "Check out after check-in day.";
  }
  if (flight) {
    for (const key of [
      "airline",
      "flightNumber",
      "departure",
      "arrival",
    ] as const)
      if (!values[key].trim()) errors[key] = "Required for a flight.";
    if (!validZone(values.endTimeZone))
      errors.endTimeZone = "Choose the arrival time zone.";
  }
  for (const field of ["time", "endTime"] as const) {
    if (
      (flight || values[field]) &&
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(values[field])
    )
      errors[field] = "Enter a local time.";
  }
  if (values.endTime && !values.time) errors.time = "Enter a start time first.";
  if (
    !flight &&
    values.endTime &&
    values.time &&
    (values.endDate || values.date) === values.date &&
    values.endTime <= values.time
  )
    errors.endTime = "End after the start time.";
  return errors;
}

export function wishlistGroups(tracks: Track[]) {
  return ["flight", "hotel", "restaurant", "activity"]
    .map((kind) => ({
      kind,
      items: tracks
        .filter(
          (t) =>
            t.planningState === "wishlist" &&
            (t.kind === "reservation" ? "activity" : t.kind) === kind,
        )
        .sort(
          (a, b) =>
            (b.createdEpoch ?? 0) - (a.createdEpoch ?? 0) ||
            a.id.localeCompare(b.id),
        ),
    }))
    .filter((group) => group.items.length);
}

export function restHotels(tracks: Track[], day: string) {
  function priority(t: Track) {
    if (t.planningState === "wishlist") return 2;
    return t.date <= day && day <= (t.endDate || t.date) ? 0 : 1;
  }
  const unique = new Map<string, Track>();
  for (const hotel of tracks
    .filter((t) => t.kind === "hotel" && t.hotelMode !== "rest")
    .sort((a, b) => priority(a) - priority(b))) {
    const key =
      hotel.placeId ||
      JSON.stringify([
        hotel.title.trim().toLowerCase(),
        hotel.location.trim().toLowerCase(),
        hotel.timeZone,
      ]);
    if (!unique.has(key)) unique.set(key, hotel);
  }
  return [...unique.values()];
}
