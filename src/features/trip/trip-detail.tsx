"use client";
import { cityNames } from "../trip/places";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronLeft, EllipsisVertical } from "lucide-react";
import { Button } from "../../components/ui/primitives";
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
        className="absolute left-0 top-0 grid size-10 place-items-center rounded-full bg-canvas"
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
  const [confirm, setConfirm] = useState(false);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");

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
  return (
    <details className="relative z-20 text-sm">
      <summary
        aria-label="Trip options"
        className="grid size-10 cursor-pointer place-items-center rounded-full bg-canvas"
      >
        <EllipsisVertical size={17} />
      </summary>
      <div className="absolute right-0 mt-2 grid w-64 gap-2 rounded-2xl bg-surface p-3 shadow-card">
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
  );
}
