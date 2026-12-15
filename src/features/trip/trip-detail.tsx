"use client";
import { cityNames, countryNames } from "../trip/places";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "../../components/ui/primitives";
import { Hero } from "./hero";
import { TripEditor } from "./new-trip";
import {
  dayDiff,
  status,
  localDay,
  readFilter,
  validDate,
  dateRange,
  type Trip,
} from "./model";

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
    Trip | "new" | "loading" | "error" | "unavailable"
  >("loading");
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(
          id === "new" ? "/api/me" : "/api/trips/" + encodeURIComponent(id),
          {
            cache: "no-store",
            signal: controller.signal,
          },
        );
        if (!response.ok) {
          setState(
            [401, 404].includes(response.status) ? "unavailable" : "error",
          );
          return;
        }
        const trip = await response.json();
        if (!controller.signal.aborted) setState(id === "new" ? "new" : trip);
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
      {state === "new" ? (
        <>
          <TripEditor range={filter} />
          <ItineraryTitle />
        </>
      ) : typeof state !== "string" ? (
        <TripDay trip={state} date={date} back={back} />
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

function ItineraryTitle() {
  return <h2 className="mt-7 text-xl font-bold">Your Itinerary</h2>;
}
function TripDay({
  trip,
  date,
  back,
}: {
  trip: Trip;
  date?: string;
  back: string;
}) {
  const [edit, setEdit] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const nights = dayDiff(trip.startDate, trip.endDate);
  async function remove() {
    try {
      const r = await fetch("/api/trips/" + trip.id, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(trip.owned ? { name } : { leave: true }),
      });
      if (!r.ok) throw new Error();
      location.replace(back);
    } catch {
      setMessage("Could not complete this action. Please try again.");
    }
  }
  if (edit)
    return (
      <>
        <TripEditor trip={trip} onCancel={() => setEdit(false)} />
        <ItineraryTitle />
      </>
    );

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
      <Hero
        image={trip.hasImage ? "/api/trips/" + trip.id + "/cover" : undefined}
        emoji={trip.emoji}
      />
      <div className="mt-5 flex items-start justify-between gap-3">
        <div className="min-w-0 wrap-anywhere">
          <p className="text-sm font-semibold text-accent">
            {countryNames(trip)} · {status(trip, today)}
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">
            {cityNames(trip)}
          </h1>
        </div>
        {trip.owned && (
          <Button variant="secondary" onClick={() => setEdit(true)}>
            Edit
          </Button>
        )}
      </div>
      <p className="mt-3 font-medium">
        {dateRange(trip)} · {nights} {nights === 1 ? "night" : "nights"}
      </p>
      <p className="mt-2 wrap-anywhere text-sm text-muted">
        {trip.travelers.join(", ")}
      </p>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer py-3 font-semibold">More</summary>
        <div className="grid gap-2">
          <Button
            variant="secondary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(
                  location.origin + "/trips/" + trip.id,
                );
                setMessage("Link copied. Only existing members can open it.");
              } catch {
                setMessage("Copy the link from the address bar.");
              }
            }}
          >
            Copy member link
          </Button>
          {!confirm ? (
            <Button
              variant="secondary"
              className="text-red-800"
              onClick={() => setConfirm(true)}
            >
              {trip.owned ? "Delete trip" : "Leave trip"}
            </Button>
          ) : (
            <>
              {trip.owned && (
                <label className="wrap-anywhere">
                  Type {cityNames(trip)} to permanently delete this trip and its
                  contents.
                  <input
                    className="mt-2 block w-full rounded-xl border border-line p-3"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
              )}
              <Button
                disabled={trip.owned && name !== cityNames(trip)}
                onClick={remove}
              >
                {trip.owned ? "Confirm deletion" : "Confirm leaving"}
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  setName("");
                  setConfirm(false);
                }}
              >
                Cancel
              </Button>
            </>
          )}
          {message && <p role="status">{message}</p>}
        </div>
      </details>
      <ItineraryTitle />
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
