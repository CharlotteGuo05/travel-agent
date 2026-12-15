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
  title: "",
  status: "pending",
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
export function checkoutDay(day: string, last: string) {
  if (!validDate(day) || day >= last) return "";
  return new Date(Date.parse(day) + 86400000).toISOString().slice(0, 10);
}
export function validateTrack(values: Fields, start: string, end: string) {
  const errors: Problems = {};
  const flight = values.kind === "flight",
    hotel = values.kind === "hotel";
  const inRange = (date: string) =>
    validDate(date) && date >= start && date <= end;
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
  if (!inRange(values.date)) errors.date = "Choose a date within this trip.";
  if (!validZone(values.timeZone))
    errors.timeZone = "Choose a valid time zone.";
  if (flight || hotel || values.endDate) {
    if (!inRange(values.endDate))
      errors.endDate = "Choose a date within this trip.";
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
