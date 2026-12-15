"use client";
import { cityNames, countryNames } from "../trip/places";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Button, Card } from "../../components/ui/primitives";
import { Cover } from "./trip-card";
import { localDay, readFilter, validDate, dateRange, type Trip } from "./model";

export function TripDetail({
  id,
  date,
  range,
  from,
}: {
  id: string;
  date?: string;
  range?: string;
  from?: string;
}) {
  const [state, setState] = useState<
    Trip | "loading" | "error" | "unavailable"
  >("loading");
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/trips/" + encodeURIComponent(id), {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) {
          setState(
            [401, 404].includes(response.status) ? "unavailable" : "error",
          );
          return;
        }
        const trip = await response.json();
        if (!controller.signal.aborted) setState(trip);
      } catch {
        if (!controller.signal.aborted) setState("error");
      }
    }
    void load();
    return () => controller.abort();
  }, [id]);
  const filter = readFilter(range ?? null);
  const back =
    from === "me"
      ? "/me"
      : filter === "all"
        ? "/trips"
        : "/trips?range=" + filter;
  return (
    <section className="mx-auto max-w-3xl">
      <Link
        href={back}
        className="mb-4 inline-flex min-h-11 items-center gap-2 text-sm font-medium"
      >
        <ArrowLeft size={17} />
        {from === "me" ? "Back to Me" : "Back to trips"}
      </Link>
      {typeof state !== "string" ? (
        <TripDay trip={state} date={date} />
      ) : state === "loading" ? (
        <p>Loading trip…</p>
      ) : state === "unavailable" ? (
        <p>Trip unavailable.</p>
      ) : (
        <Button onClick={() => location.reload()}>Retry</Button>
      )}
    </section>
  );
}

function TripDay({ trip, date }: { trip: Trip; date?: string }) {
  const today = localDay(trip.timeZone, new Date());
  const selected =
    date && validDate(date) && date >= trip.startDate && date <= trip.endDate
      ? date
      : today < trip.startDate
        ? trip.startDate
        : today > trip.endDate
          ? trip.endDate
          : today;
  return (
    <>
      <Card className="flex items-center gap-4">
        <Cover trip={trip} />
        <div className="min-w-0 wrap-anywhere">
          <h1 className="text-xl font-bold">
            {cityNames(trip)}, {countryNames(trip)}
          </h1>
          <p className="text-sm text-muted">{dateRange(trip)}</p>
          <p className="text-sm text-muted">{trip.travelers.join(", ")}</p>
        </div>
      </Card>
      {!!trip.destinations?.length && (
        <ol className="mt-4 grid gap-2">
          {trip.destinations.map((stop, i) => (
            <li
              key={i}
              className="flex flex-wrap items-center justify-between gap-2 text-sm"
            >
              <span>
                {i + 1}. {stop.city}, {stop.country}
              </span>
              <span className="text-muted">{stop.timeZone}</span>
            </li>
          ))}
        </ol>
      )}
      <h2 className="mt-7 text-xl font-bold">Your itinerary</h2>
      <time
        dateTime={selected}
        className="mt-2 inline-block rounded-full bg-ink px-4 py-2 text-sm text-white"
      >
        {new Date(selected).toLocaleDateString("en-US", {
          timeZone: "UTC",
          dateStyle: "full",
        })}
      </time>
    </>
  );
}
