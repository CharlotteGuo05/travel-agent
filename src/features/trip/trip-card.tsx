import { cityNames, countryNames } from "../trip/places";
import Link from "next/link";
import Image from "next/image";
import { CalendarDays, Users, MapPin } from "lucide-react";
import { Card, Pill } from "../../components/ui/primitives";
import { dateRange, localDay, status, type Trip, type Filter } from "./model";

export function Cover({ trip }: { trip: Trip }) {
  return (
    <div className="sky-cover relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-2xl border border-line bg-white text-3xl text-muted sm:size-20">
      {trip.hasImage ? (
        <Image
          alt=""
          unoptimized
          fill
          className="object-cover"
          src={`/api/trips/${trip.id}/cover`}
        />
      ) : (
        trip.emoji || <MapPin />
      )}
    </div>
  );
}

export function TripCard({
  trip,
  now,
  filter,
}: {
  trip: Trip;
  now: Date;
  filter: Filter;
}) {
  const today = localDay(trip.timeZone, now);
  const label = status(trip, today);
  return (
    <Link
      className="block rounded-card"
      href={`/trips/${trip.id}${filter === "all" ? "" : "?range=" + filter}`}
      onClick={() => {
        sessionStorage.setItem("tripListScroll", String(window.scrollY));
      }}
    >
      <Card className="flex items-center gap-3 p-4 transition-colors hover:border-accent sm:gap-5 sm:p-5">
        <Cover trip={trip} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
            <h3 className="text-xl font-semibold wrap-anywhere">
              {cityNames(trip)}
              {countryNames(trip) && (
                <span className="text-sm font-normal text-muted">
                  {" "}
                  · {countryNames(trip)}
                </span>
              )}
            </h3>
            <Pill
              tone={
                trip.startDate > today
                  ? "countdown"
                  : label === "Completed"
                    ? "neutral"
                    : "positive"
              }
            >
              {label}
            </Pill>
          </div>
          <div className="mt-1 flex flex-col gap-x-5 gap-y-1 text-label text-muted sm:flex-row">
            <span className="flex shrink-0 items-center gap-1.5">
              <CalendarDays size={14} />
              {dateRange(trip)}
            </span>
            <span className="flex min-w-0 items-center gap-1.5">
              <Users size={14} className="shrink-0" />
              <span className="truncate">{trip.travelers.join(", ")}</span>
            </span>
          </div>
        </div>
      </Card>
    </Link>
  );
}
