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
  const [attempt, retry] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const path =
      id === "new" ? "/api/me" : "/api/trips/" + encodeURIComponent(id);
    async function checkAccess() {
      if (document.visibilityState !== "visible") return;
      try {
        const response = await fetch(path, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (
          !controller.signal.aborted &&
          [401, 403, 404].includes(response.status)
        )
          setState("unavailable");
      } catch {
        // A lost connection must not discard drafts.
      }
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function load(repeated = false) {
      try {
        const response = await fetch(path, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        if ([502, 503, 504].includes(response.status) && !repeated) {
          timer = setTimeout(() => void load(true), 600);
          return;
        }
        if (!response.ok) {
          setState(
            [401, 403, 404].includes(response.status) ? "unavailable" : "error",
          );
          return;
        }
        const trip = await response.json();
        if (controller.signal.aborted) return;
        if (id !== "new") {
          setState(trip);
          return;
        }
        const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        const day = localDay(timeZone, new Date());
        setState({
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
        });
      } catch {
        if (controller.signal.aborted) return;
        if (!repeated && navigator.onLine)
          timer = setTimeout(() => void load(true), 600);
        else setState("error");
      }
    }
    void load();
    document.addEventListener("visibilitychange", checkAccess);
    return () => {
      clearTimeout(timer);
      controller.abort();
      document.removeEventListener("visibilitychange", checkAccess);
    };
  }, [id, attempt]);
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
        <div role="alert" className="grid justify-items-start gap-3 pt-16">
          <p>Couldn’t load this trip. Check your connection and try again.</p>
          <Button
            onClick={() => {
              setState("loading");
              retry((n) => n + 1);
            }}
          >
            Retry
          </Button>
        </div>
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
