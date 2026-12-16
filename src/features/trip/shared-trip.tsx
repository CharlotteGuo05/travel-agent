"use client";
import { useEffect, useState } from "react";
import { ArrowUpRight, MapPin } from "lucide-react";
import { Button, Card } from "../../components/ui/primitives";
import { dayDiff, localDay } from "./model";
import { sharedRows, type PublicTrip } from "./shared-rows";
const format = (day: string, style: Intl.DateTimeFormatOptions) =>
  new Date(day).toLocaleDateString("en-US", { timeZone: "UTC", ...style });
export function SharedSchedule({ trip }: { trip: PublicTrip }) {
  const { startDate: first, endDate: last } = trip;
  const [selected, pick] = useState(() => {
    const today = localDay(trip.timeZone, new Date());
    return today < first ? first : today > last ? last : today;
  });
  const rows = sharedRows(trip.tracks, selected);
  const count = dayDiff(first, last) + 1;
  const offset = Math.max(
    0,
    Math.min(dayDiff(first, selected) - 15, count - 31),
  );
  return (
    <div className="grid min-w-0 gap-4">
      <div>
        <p className="mb-2 text-xs font-medium text-accent">
          Shared trip · View only
        </p>
        <h1 className="text-[28px] leading-tight wrap-anywhere">{trip.city}</h1>
        <p className="mt-2 text-sm text-muted">
          {format(first, { dateStyle: "medium" })} –{" "}
          {format(last, { dateStyle: "medium" })}
        </p>
      </div>
      <div
        className="flex min-w-0 gap-2 overflow-x-auto py-2"
        role="group"
        aria-label="Trip days"
      >
        {Array.from({ length: Math.min(count, 31) }, (_, i) => {
          const day = new Date(Date.parse(first) + (offset + i) * 86400000)
            .toISOString()
            .slice(0, 10);
          return (
            <button
              key={day}
              ref={(node) => {
                if (node && day === selected && node.parentElement) {
                  const parent = node.parentElement;
                  parent.scrollLeft =
                    node.getBoundingClientRect().left -
                    parent.getBoundingClientRect().left +
                    parent.scrollLeft -
                    parent.clientWidth / 2 +
                    node.clientWidth / 2;
                }
              }}
              aria-label={day}
              aria-pressed={day === selected}
              onClick={() => pick(day)}
              className="day-tile grid size-14 shrink-0 place-content-center"
            >
              <span className="text-xs">
                {format(day, { weekday: "short" })}
              </span>
              {Number(day.slice(-2))}
            </button>
          );
        })}
      </div>
      <h2 className="text-lg font-medium">
        {format(selected, { weekday: "long", month: "short", day: "numeric" })}
      </h2>
      {rows.length === 0 && <p className="text-sm text-muted">No plans yet.</p>}
      {rows.map(({ track: t, time, event, paired }) => {
        const place = t.location || t.arrival;
        return (
          <Card key={t.id + event} className="grid gap-2">
            <p className="text-sm text-accent capitalize">
              {event || t.kind} · {time || "Anytime"}{" "}
              {paired && (
                <span>
                  → {t.endTime}{" "}
                  {t.date !== t.endDate &&
                    format(t.endDate, { month: "short", day: "numeric" })}
                </span>
              )}
            </p>
            <p className="font-medium wrap-anywhere">{t.title}</p>
            {t.departure && (
              <p className="text-sm">
                {t.departure} → {t.arrival}
              </p>
            )}
            {place && (
              <a
                className="flex min-h-11 items-center gap-2 text-sm text-accent wrap-anywhere"
                target="_blank"
                rel="noopener noreferrer"
                href={
                  "https://www.google.com/maps/search/?api=1&query=" +
                  encodeURIComponent(place)
                }
              >
                <MapPin className="shrink-0" size={16} />
                {place}
                <ArrowUpRight className="shrink-0" size={15} />
              </a>
            )}
          </Card>
        );
      })}
    </div>
  );
}
export function SharedTrip({ token }: { token: string }) {
  const [trip, set] = useState<PublicTrip>();
  const [error, fail] = useState("");
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await fetch(
          "/api/share/" + encodeURIComponent(token),
          {
            cache: "no-store",
            credentials: "omit",
            referrerPolicy: "no-referrer",
          },
        );
        const data = await response.json();
        if (!active) return;
        if (response.ok) {
          set(data);
          fail("");
        } else {
          set(undefined);
          fail(response.status === 404 ? "Link expired." : "Trip unavailable.");
        }
      } catch {
        if (active) fail("Trip unavailable.");
      }
    }
    void load();
    window.addEventListener("focus", load);
    window.addEventListener("pageshow", load);
    return () => {
      active = false;
      window.removeEventListener("focus", load);
      window.removeEventListener("pageshow", load);
    };
  }, [token]);
  if (error) return <p role="alert">{error}</p>;
  if (!trip) return <p>Loading trip…</p>;
  return (
    <section className="mx-auto grid max-w-xl gap-6">
      <SharedSchedule trip={trip} />
      <Button asChild variant="secondary">
        <a href={"/trips/" + trip.id} rel="noreferrer">
          Open my trip
        </a>
      </Button>
    </section>
  );
}
