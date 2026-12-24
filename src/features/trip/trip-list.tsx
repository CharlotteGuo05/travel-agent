"use client";
import { GuestHint } from "../../components/ui/web-app";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ListFilter, Luggage, Plus } from "lucide-react";
import { Button } from "../../components/ui/primitives";
import { filters, readFilter, groupTrips, type Trip } from "./model";
import { TripCard } from "./trip-card";

export function TripList({ range }: { range?: string }) {
  const [state, setState] = useState<"loading" | "guest" | "error" | Trip[]>(
    "loading",
  );
  const [filter, setFilter] = useState(readFilter(range ?? null));
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const controller = new AbortController();
    const refresh = () => setNow(new Date());
    const timer = setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    async function load() {
      try {
        const response = await fetch("/api/trips", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (response.status === 401) {
          setState("guest");
          return;
        }
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!controller.signal.aborted) setState(data.trips);
      } catch {
        if (!controller.signal.aborted) setState("error");
      }
    }
    void load();
    return () => {
      controller.abort();
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  useEffect(() => {
    if (!Array.isArray(state)) return;
    const scroll = sessionStorage.getItem("tripListScroll");
    if (scroll) {
      window.scrollTo(0, Number(scroll));
      sessionStorage.removeItem("tripListScroll");
    }
  }, [state]);
  const { upcoming, past } = groupTrips(
    Array.isArray(state) ? state : [],
    filter,
    now,
  );
  function select(value: string) {
    const next = readFilter(value);
    setFilter(next);
    window.history.replaceState(
      null,
      "",
      next === "all" ? "/trips" : "/trips?range=" + next,
    );
  }
  function cards(trips: Trip[]) {
    return trips.map((trip) => (
      <TripCard key={trip.id} trip={trip} now={now} filter={filter} />
    ));
  }
  return (
    <section className="mx-auto max-w-3xl">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[28px] leading-[34px] font-semibold tracking-tight">
          Upcoming Trips
        </h1>
        {Array.isArray(state) && (
          <Button asChild>
            <Link
              href={
                filter === "all" ? "/trips/new" : "/trips/new?range=" + filter
              }
            >
              <Plus size={17} />
              New Trip
            </Link>
          </Button>
        )}
      </div>
      {state === "loading" ? (
        <p role="status">Loading trips…</p>
      ) : state === "error" ? (
        <div role="alert">
          Couldn’t load your trips.{" "}
          <Button onClick={() => location.reload()}>Retry</Button>
        </div>
      ) : state === "guest" ? (
        <div className="flex min-h-[50svh] flex-col items-center justify-center gap-4">
          <span className="glass-pill rounded-full bg-neutral-pill p-5 text-muted">
            <Luggage size={34} />
          </span>
          <GuestHint />
          <div className="flex gap-2">
            <Button asChild variant="secondary">
              <Link href="/me">Sign in</Link>
            </Button>
            <Button asChild>
              <Link href="/me?next=create">
                <Plus size={16} />
                Create Trip
              </Link>
            </Button>
          </div>
        </div>
      ) : (
        <>
          <label className="glass-pill mb-4 inline-flex min-h-11 items-center gap-1 rounded-full border border-line bg-surface px-3 text-sm font-medium">
            <ListFilter size={16} />
            <select
              aria-label="Filter trips"
              className="min-h-11"
              value={filter}
              onChange={(e) => select(e.target.value)}
            >
              {(["all", "1", "3", "12"] as const).map((key) => (
                <option key={key} value={key}>
                  {filters[key]}
                </option>
              ))}
            </select>
          </label>
          <div className="grid gap-3">
            {upcoming.length ? (
              cards(upcoming)
            ) : (
              <div className="grid justify-items-center gap-3 py-12 text-muted">
                <Luggage size={38} className="text-accent" />
                {filter !== "all" ? (
                  <>
                    <p>No trips in this date range.</p>
                    <Button variant="secondary" onClick={() => select("all")}>
                      Clear filter
                    </Button>
                  </>
                ) : (
                  <p>
                    {state.length
                      ? "No upcoming trips."
                      : "Create your first trip"}
                  </p>
                )}
              </div>
            )}
          </div>
          {past.length > 0 && (
            <>
              <h2 className="mt-8 mb-4 text-xl font-semibold">Past Trips</h2>
              <div className="grid gap-3">{cards(past)}</div>
            </>
          )}
        </>
      )}
    </section>
  );
}
