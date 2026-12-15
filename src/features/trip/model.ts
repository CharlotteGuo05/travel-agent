import type { Destination } from "../trip/places";
import { isSingleEmoji } from "../me/profile";

export type TripInput = {
  city: string;
  country: string;
  startDate: string;
  endDate: string;
  timeZone: string;
  emoji: string;
};
export type TrackSummary = {
  id: string;
  title: string;
  date: string;
  kind: string;
  status: string;
  location: string | null;
  time: string | null;
};
export type Trip = TripInput & {
  id: string;
  destinations?: Destination[];
  owned: boolean;
  gallery?: string[];
  openCount?: number;
  tracks?: TrackSummary[];
  hasImage: boolean;
  travelers: string[];
};
export const filters = {
  all: "All trips",
  "1": "1 month",
  "3": "3 months",
  "12": "1 year",
} as const;
export type Filter = keyof typeof filters;
export function readFilter(value: string | null): Filter {
  return value === "1" || value === "3" || value === "12" ? value : "all";
}

export function validDate(value: string) {
  if (!/^[1-9]\d{3}-\d\d-\d\d$/.test(value)) return false;
  const date = new Date(value);
  return !isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function validateTrip(input: TripInput) {
  for (const label of ["city", "country"] as const) {
    const value = input[label].trim();
    if (!value || value.length > 100 || /\p{Cc}/u.test(value))
      return "Enter a " + label + " of 1–100 characters.";
  }
  if (!validDate(input.startDate) || !validDate(input.endDate))
    return "Choose valid start and end dates.";
  if (input.endDate < input.startDate)
    return "End date cannot be before start date.";
  if (
    input.timeZone !== "UTC" &&
    !/^[A-Za-z_]+\/[A-Za-z_0-9+\-/]+$/.test(input.timeZone)
  )
    return "Select a destination time zone.";
  try {
    new Intl.DateTimeFormat("en", { timeZone: input.timeZone });
  } catch {
    return "Select a destination time zone.";
  }
  if (
    input.emoji &&
    !isSingleEmoji(input.emoji) &&
    !/^[A-Z]$/.test(input.emoji)
  )
    return "Use one emoji or one capital letter.";
  return null;
}
export function localDay(timeZone: string, now: Date) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}
export function dayDiff(from: string, to: string) {
  return (Date.parse(to) - Date.parse(from)) / 86400000;
}
// Use calendar months. January 31 + one month is the last day of February.
export function addMonths(day: string, months: number) {
  const date = new Date(day);
  const target = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months + 1, 0),
  );
  target.setUTCDate(Math.min(date.getUTCDate(), target.getUTCDate()));
  return target.toISOString().slice(0, 10);
}
export function status(trip: Trip, today: string) {
  if (trip.endDate < today) return "Completed";
  if (trip.startDate < today) return "In progress";
  const n = dayDiff(today, trip.startDate);
  return n === 0 ? "Today" : n === 1 ? "In 1 day" : `In ${n} days`;
}
export function groupTrips(trips: Trip[], filter: Filter, now: Date) {
  const active: Trip[] = [],
    future: Trip[] = [],
    past: Trip[] = [];
  for (const trip of trips) {
    const today = localDay(trip.timeZone, now);
    if (trip.endDate < today) {
      if (filter === "all") past.push(trip);
    } else if (trip.startDate <= today) active.push(trip);
    else if (
      filter === "all" ||
      trip.startDate <= addMonths(today, Number(filter))
    )
      future.push(trip);
  }
  const byStart = (a: Trip, b: Trip) => a.startDate.localeCompare(b.startDate);
  return {
    upcoming: [...active.sort(byStart), ...future.sort(byStart)],
    past: past.sort((a, b) => b.endDate.localeCompare(a.endDate)),
  };
}

const dates = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  month: "short",
  day: "numeric",
  year: "numeric",
});
export function dateRange(trip: Trip) {
  return dates.formatRange(new Date(trip.startDate), new Date(trip.endDate));
}
