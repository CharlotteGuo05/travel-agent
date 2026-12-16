"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronLeft, EllipsisVertical } from "lucide-react";
import { Button } from "../../components/ui/primitives";
import { SharePanel } from "./share-panel";
import { TripHeader } from "./new-trip";
import { localDay, readFilter, type Trip } from "./model";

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
  const [busy, setBusy] = useState(false);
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
        if (controller.signal.aborted) return;
        const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        const day = localDay(timeZone, new Date());
        setState(
          id === "new"
            ? {
                id: "",
                city: "",
                country: "",
                timeZone,
                startDate: day,
                endDate: day,
                emoji: "",
                owned: true,
                hasImage: false,
                travelers: [trip.displayName],
                destinations: [],
              }
            : trip,
        );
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
    <section data-trip-detail className="relative mx-auto max-w-2xl">
      <Link
        href={back}
        aria-label={from === "me" ? "Back to Me" : "Back to trips"}
        aria-disabled={busy}
        onClick={(e) => {
          if (busy) e.preventDefault();
        }}
        className="glass absolute left-3 top-3 z-10 grid size-11 place-items-center rounded-full"
      >
        <ChevronLeft size={18} />
      </Link>
      {typeof state !== "string" ? (
        <TripHeader
          initial={state}
          date={date}
          saved={setState}
          busy={setBusy}
          menu={state.id ? <Menu trip={state} back={back} /> : null}
        />
      ) : state === "loading" ? (
        <p className="pt-14">Loading trip…</p>
      ) : state === "unavailable" ? (
        <p className="pt-14">Trip unavailable.</p>
      ) : (
        <Button className="mt-14" onClick={() => location.reload()}>
          Retry
        </Button>
      )}
    </section>
  );
}
function Menu({ trip, back }: { trip: Trip; back: string }) {
  const [removing, setRemoving] = useState(false);
  const [message, setMessage] = useState("");

  async function remove() {
    if (removing) return;
    setRemoving(true);
    try {
      const r = await fetch("/api/trips/" + trip.id, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(trip.owned ? { delete: true } : { leave: true }),
      });
      if (!r.ok) throw new Error();
      location.replace(back);
    } catch {
      setRemoving(false);
      setMessage("Could not complete this action. Please try again.");
    }
  }
  return (
    <details className="relative z-20 text-sm">
      <summary
        aria-label="Trip options"
        className="glass grid size-11 cursor-pointer place-items-center rounded-full"
      >
        <EllipsisVertical size={17} />
      </summary>
      <div className="glass pop-in absolute right-0 mt-2 grid w-64 gap-2 rounded-3xl p-4 [&>*]:min-h-11">
        {trip.owned && (
          <SharePanel tripId={trip.id} refresh={() => location.reload()} />
        )}
        <Button
          variant="secondary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(
                location.origin +
                  "/trips/" +
                  trip.id +
                  "?date=" +
                  (new URL(location.href).searchParams.get("date") ??
                    trip.startDate),
              );
              setMessage("Link copied. Only existing members can open it.");
            } catch {
              setMessage("Copy the link from the address bar.");
            }
          }}
        >
          Copy member link
        </Button>
        <Button
          variant="secondary"
          className="text-red-800"
          disabled={removing}
          onClick={remove}
        >
          {trip.owned ? "Delete trip" : "Leave trip"}
        </Button>
        {message && <p role="status">{message}</p>}
      </div>
    </details>
  );
}
