import { GlassSurface } from "../../components/ui/glass-surface";
import { usePlanner } from "./use-planner";
import { daySignature, eventKey, periods } from "./placement";
import { routeBefore, scheduleNote } from "../map/travel";
import { Fragment, useCallback } from "react";
import { TravelOptions } from "../map/travel-options";

import { TripMap } from "../map/trip-map";
import { dayPlan } from "../map/stops";
import { DatePicker } from "../../components/ui/pickers";
import { useEffect, useRef, useState } from "react";
import { CalendarDays, ArrowUp, X } from "lucide-react";
import { WeatherRows } from "./weather-rows";
import { timelineRows } from "./timeline";
import { TrackPreview, FlightTimes } from "./track-preview";
import { restHotels, wishlistGroups } from "./track";
import { TrackEditor } from "./track-editor";
import { Gallery } from "./gallery";
import { Comments } from "./comments";
import {
  CalendarCheck,
  SlidersHorizontal,
  PlaneTakeoff,
  PlaneLanding,
  BedDouble,
  Utensils,
  Ticket,
  MapPin,
} from "lucide-react";
import { CityDropdown } from "./destinations";
import {
  localDay,
  dayDiff,
  status,
  validDate,
  type Trip,
  type TrackSummary,
} from "./model";
import type { Destination } from "./places";

type Draft = Trip & { photo?: File; destinations: Destination[] };
const fmt = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Date(day).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });

function Days({
  cities,
  changed,
  tripId,
  zone,
  editable,
  filter,
  setFilter,
  start,
  end,
  selected,
  select,
  tracks: original,
}: {
  cities: Destination[];
  start: string;
  end: string;
  selected: string;
  select: (day: string) => void;
  changed: (
    day: string,
    items: TrackSummary[],
    gallery: string[] | undefined,
    dates: { startDate: string; endDate: string },
  ) => void;
  tracks: TrackSummary[];
  tripId: string;
  zone: string;
  editable: boolean;
  filter: string;
  setFilter: (v: string) => void;
}) {
  const editor = {
    hotels: restHotels(original, selected),
    tripId,
    zone,
    first: start,
    last: end,
    day: selected,
    changed,
  };
  const [expanded, expand] = useState(false);
  const handle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!expanded) return;
    const desktop = matchMedia("(min-width: 960px)");
    function dismiss(event: Event) {
      if (
        desktop.matches ||
        document.querySelector('[role="dialog"], dialog[open]')
      )
        return;
      if (
        event.target instanceof Node &&
        !handle.current?.parentElement?.contains(event.target)
      )
        expand(false);
    }
    function reset() {
      expand(false);
    }
    desktop.addEventListener("change", reset);
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("focusin", dismiss);
    return () => {
      desktop.removeEventListener("change", reset);
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("focusin", dismiss);
    };
  }, [expanded]);
  const touchY = useRef(0);
  const planner = usePlanner(tripId, original, selected, changed, expand);
  const tracks = planner.tracks;
  const signature = daySignature(original, selected);
  const [times, setTimes] = useState<Record<string, number | undefined>>({});
  const report = useCallback(
    (key: string, seconds?: number) =>
      setTimes((old) => {
        if (old[key] === seconds) return old;
        const next = { ...old };
        if (seconds === undefined) delete next[key];
        else next[key] = seconds;
        return next;
      }),
    [],
  );
  const groups = wishlistGroups(tracks);
  const total = groups.reduce((sum, g) => sum + g.items.length, 0);
  const { events, stops } = dayPlan(
    tracks.filter((t) => t.planningState !== "wishlist"),
    selected,
    filter,
  );
  const items = timelineRows(events);
  const period = periods(items);
  const planned = planner.pending
    ? dayPlan(original, selected, filter).stops
    : stops;
  const icons: Record<string, typeof MapPin> = {
    flight: PlaneTakeoff,
    hotel: BedDouble,
    restaurant: Utensils,
    reservation: Ticket,
    activity: MapPin,
  };
  const count = dayDiff(start, end) + 1;
  const offset = Math.max(
    0,
    Math.min(count - 90, dayDiff(start, selected) - 45),
  );
  const active = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const el = active.current;
    if (el && el.parentElement)
      el.parentElement.scrollLeft =
        el.offsetLeft - el.parentElement.clientWidth / 2 + el.clientWidth / 2;
  }, [selected, start, end]);
  return (
    <>
      {planner.controls}
      <div className="trip-tools">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-semibold">Your itinerary</h2>
          {(editable || tracks.length > 0) && (
            <div className="flex flex-wrap items-center gap-2">
              <label className="glass-pill relative grid size-11 place-items-center rounded-full bg-neutral-pill focus-within:ring-2">
                <SlidersHorizontal size={16} />
                <select
                  aria-label="Filter by booking status"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  className="absolute inset-0 size-full cursor-pointer opacity-0"
                >
                  <option value="all">All plans</option>
                  <option value="pending">Pending</option>
                  <option value="booked">Booked</option>
                </select>
              </label>
              {filter !== "all" && (
                <button
                  onClick={() => setFilter("all")}
                  className={`glass-pill rounded-full px-3 py-1 text-sm capitalize ${filter}`}
                >
                  {filter} ×
                </button>
              )}
              {editable && <TrackEditor {...editor} />}
            </div>
          )}
        </div>
        <div
          aria-label="Trip days"
          role="group"
          className="relative mt-2 -mx-1 flex gap-2 overflow-x-auto px-1 py-2"
        >
          {Array.from({ length: Math.min(90, count) }, (_, i) => {
            const day = new Date(Date.parse(start) + (offset + i) * 86400000)
              .toISOString()
              .slice(0, 10);
            return (
              <button
                key={day}
                data-drop={JSON.stringify({ day })}
                ref={day === selected ? active : null}
                aria-pressed={day === selected}
                aria-label={fmt(day, { dateStyle: "full" })}
                onClick={() => select(day)}
                onKeyDown={(event) => {
                  const tile = event.currentTarget;
                  const next =
                    event.key === "ArrowRight"
                      ? tile.nextElementSibling
                      : event.key === "ArrowLeft"
                        ? tile.previousElementSibling
                        : null;
                  if (next instanceof HTMLButtonElement) {
                    event.preventDefault();
                    next.focus();
                  }
                }}
                className="day-tile grid h-13 min-w-14 shrink-0 place-content-center text-base font-semibold"
              >
                <span className="relative text-[10px] font-normal uppercase">
                  {fmt(day, { weekday: "short" })}
                </span>
                <span className="relative">{Number(day.slice(-2))}</span>
              </button>
            );
          })}
        </div>
        <WeatherRows
          tracks={tracks}
          tripId={tripId}
          cities={cities}
          date={selected}
        />
      </div>
      <div className="planning-rail">
        {" "}
        {tripId && (
          <aside
            aria-label="Wishlist"
            data-drop={JSON.stringify({ day: "" })}
            className="trip-wishlist glass-widget rounded-card"
            data-expanded={expanded}
            onKeyDown={(e) => {
              if (
                expanded &&
                e.key === "Escape" &&
                e.currentTarget.contains(e.target as Node)
              ) {
                expand(false);
                handle.current?.focus();
              }
            }}
          >
            <button
              type="button"
              ref={handle}
              className="wish-handle flex w-full items-center justify-between gap-3 px-5 py-3 font-semibold"
              aria-expanded={expanded}
              aria-controls="wish-list"
              onClick={() => expand(!expanded)}
              onTouchStart={(e) => {
                touchY.current = e.touches[0].clientY;
              }}
              onTouchEnd={(e) => {
                const delta = e.changedTouches[0].clientY - touchY.current;
                if (Math.abs(delta) > 25) expand(delta < 0);
              }}
            >
              <span>Wishlist · {total}</span>
              <ArrowUp className={expanded ? "rotate-180" : ""} size={18} />
            </button>
            <div id="wish-list" className="wish-body grid gap-4 px-4 pb-4">
              <div className="wish-toolbar">
                <h2 className="wish-heading text-xl font-semibold">
                  Wishlist · {total}
                </h2>
                {editable && (
                  <div>
                    <TrackEditor {...editor} wishlist />
                  </div>
                )}
              </div>
              {!total && (
                <p className="text-sm text-muted">
                  Save ideas here before choosing a day.
                </p>
              )}
              {groups.map(({ kind, items }) => {
                const Icon = icons[kind];
                return (
                  <section className="grid min-w-0 gap-2" key={kind}>
                    <h3 className="flex items-center gap-2 text-sm font-semibold capitalize">
                      <Icon size={22} className="text-accent" />
                      {kind}
                    </h3>
                    {items.map((t) => (
                      <div
                        key={t.id}
                        data-move-card
                        className="relative rounded-2xl bg-neutral-pill p-3"
                      >
                        <TrackPreview track={t} tripId={tripId} />
                        <div className="flex items-center justify-between gap-2">
                          {editable && planner.handle(t)}
                          <strong className="flex-1 text-lg leading-tight wrap-anywhere">
                            {t.hotelMode === "rest" ? "Rest · " : ""}
                            {t.title}
                          </strong>
                          {editable && (
                            <TrackEditor {...editor} track={t} wishlist />
                          )}
                        </div>
                        {t.estimatedMinutes && (
                          <p className="mt-1 text-xs text-muted">
                            {t.estimatedMinutes} min
                          </p>
                        )}
                      </div>
                    ))}
                  </section>
                );
              })}
            </div>
          </aside>
        )}
        <TripMap tripId={tripId} stops={planned} day={selected} />
      </div>
      <div
        className="trip-timeline min-w-0"
        data-drop={JSON.stringify({ day: selected })}
      >
        {!items.length ? (
          <p className="flex items-center gap-2 text-sm text-muted">
            <CalendarCheck size={17} />
            {filter === "all" ? "No plans yet" : "No matching plans"}
          </p>
        ) : (
          <ol className="grid gap-4">
            {items.map(
              ({ track: t, event, time, ending, paired }, rowIndex) => {
                const Icon = icons[t.kind] ?? MapPin;
                const delta = paired
                  ? (Date.parse(t.endDate) - Date.parse(t.date)) / 86400000
                  : 0;
                if (event === "Arrival")
                  return (
                    <li
                      key={t.id + "-end"}
                      id={t.id + "-end"}
                      aria-label={"Arrival · " + t.title}
                      className="glass-widget relative flex min-h-11 items-center gap-2 rounded-card p-3"
                    >
                      <div className="w-16 shrink-0 text-lg font-semibold tabular-nums">
                        <time dateTime={selected + "T" + time}>{time}</time>
                        <span className="block text-xs font-normal text-muted">
                          {t.arrival}
                        </span>
                      </div>
                      <span className="relative flex min-w-0 items-center gap-2 border-l border-line pl-4 text-sm text-muted">
                        <span className="absolute -left-1 size-2 rounded-full bg-baby-blue" />
                        <PlaneLanding
                          size={23}
                          className="shrink-0 text-accent"
                        />
                        Arrival · {t.flightNumber || t.title}
                      </span>
                      <TrackPreview tripId={tripId} track={t} event={event} />
                    </li>
                  );
                const index = events.findIndex(
                  (e) => e.track === t && e.ending === ending,
                );
                const leg = routeBefore(events, stops, index);
                const row = items[rowIndex];
                const band = period[rowIndex];
                const insert = { day: selected, before: eventKey(row), band };
                const note =
                  filter === "all"
                    ? scheduleNote(events, stops, index, times)
                    : "";
                const id = ending ? t.id + "-end" : t.id;
                const label =
                  t.hotelMode === "rest"
                    ? "Hotel rest"
                    : event ||
                      (t.activityType && t.activityType !== "Other"
                        ? t.activityType
                        : t.kind);
                const airport = t.kind === "flight" ? t.departure : "";

                return (
                  <Fragment key={id}>
                    <li
                      data-drop={JSON.stringify(insert)}
                      className="flex min-h-8 items-center gap-2 text-xs font-medium text-muted"
                    >
                      {(!rowIndex || period[rowIndex - 1] !== band) && (
                        <span className="text-xl font-semibold tracking-tight text-ink">
                          {band}
                        </span>
                      )}
                      <span className="h-px flex-1 bg-line" />
                      {editable && (
                        <TrackEditor
                          {...editor}
                          insert={insert}
                          signature={signature}
                        />
                      )}
                    </li>
                    {leg && (
                      <li
                        data-drop={JSON.stringify(insert)}
                        className="-my-4 ml-16 min-w-0 border-l border-dashed border-line py-2 pl-4"
                      >
                        {planner.pending &&
                        (!planned.some(
                          (s) => s.trackId === events[index - 1].track.id,
                        ) ||
                          !planned.some((s) => s.trackId === t.id)) ? (
                          "Updating…"
                        ) : leg === "missing" ? (
                          <span className="block text-xs text-muted">
                            Location needed
                          </span>
                        ) : (
                          <TravelOptions
                            tripId={tripId}
                            day={selected}
                            leg={leg}
                            report={report}
                          />
                        )}
                      </li>
                    )}
                    <li
                      id={id}
                      data-drop={JSON.stringify(insert)}
                      aria-label={label + " · " + t.title}
                      className="flex gap-2"
                    >
                      <div className="flex w-16 shrink-0 flex-col justify-between gap-3 pt-4 pb-3 text-left text-lg font-semibold tabular-nums">
                        <div>
                          {airport && (
                            <span className="sr-only">Departure </span>
                          )}
                          {time ? (
                            <time dateTime={selected + "T" + time}>{time}</time>
                          ) : (
                            <span className="text-xs font-normal text-muted">
                              —
                            </span>
                          )}
                          {airport && (
                            <span className="block text-xs font-normal text-muted wrap-anywhere">
                              {airport}
                            </span>
                          )}
                        </div>
                        {paired && (
                          <div>
                            <span className="sr-only">Arrival </span>
                            <time dateTime={t.endDate + "T" + t.endTime}>
                              {t.endTime}
                            </time>
                            {delta !== 0 && (
                              <sup className="text-[10px] text-accent">
                                {delta > 0 ? "+" : ""}
                                {delta}
                              </sup>
                            )}
                            <span className="block text-xs font-normal text-muted">
                              {t.arrival}
                            </span>
                          </div>
                        )}
                      </div>
                      <div className="relative min-w-0 flex-1 border-l border-dashed border-line pl-4">
                        {paired && (
                          <>
                            <span className="absolute top-6 bottom-10 -left-px w-px bg-baby-blue" />
                            <span className="absolute bottom-9 -left-1 size-2 rounded-full bg-baby-blue" />
                          </>
                        )}
                        <span className="absolute top-5 -left-1 size-2 rounded-full bg-baby-blue" />
                        <div
                          data-move-card
                          className="track-card glass-widget relative rounded-card p-4 max-[390px]:px-3"
                        >
                          <TrackPreview
                            tripId={tripId}
                            track={t}
                            event={event}
                          />
                          {note && (
                            <p
                              aria-live="polite"
                              className={
                                note.includes("late")
                                  ? "mb-2 text-xs text-rose-700"
                                  : "mb-2 text-xs text-muted"
                              }
                            >
                              {note}
                            </p>
                          )}
                          <div className="track-meta flex items-center gap-1.5 text-label text-muted capitalize">
                            {editable && !ending && planner.handle(t)}
                            <Icon size={24} className="shrink-0 text-accent" />
                            <span className="min-w-0 grow font-medium wrap-anywhere">
                              {airport ? "Flight" : label}
                            </span>
                            {t.hotelMode !== "rest" && (
                              <span
                                className={
                                  "glass-pill ml-auto rounded-full px-2 py-1 " +
                                  (t.status === "booked" ? "booked" : "pending")
                                }
                              >
                                {t.status}
                              </span>
                            )}
                            {editable && (
                              <TrackEditor
                                {...editor}
                                track={t}
                                event={event}
                                ending={ending}
                              />
                            )}
                          </div>
                          <p className="mt-2 text-xl leading-tight font-semibold wrap-anywhere">
                            {t.title}
                          </p>
                          {t.estimatedMinutes && (
                            <p className="text-sm text-muted">
                              {t.estimatedMinutes} min estimated
                            </p>
                          )}
                          {editable &&
                            t.kind === "hotel" &&
                            t.hotelMode !== "rest" &&
                            !ending && <TrackEditor {...editor} restAt={t} />}
                          {t.kind === "flight" && t.endTime && (
                            <FlightTimes track={t} />
                          )}
                          {!airport && t.location && t.location !== t.title && (
                            <p className="mt-1 text-label text-muted wrap-anywhere">
                              {t.location}
                            </p>
                          )}
                        </div>
                      </div>
                    </li>
                  </Fragment>
                );
              },
            )}
          </ol>
        )}
        {editable && (
          <div
            data-drop={JSON.stringify({ day: selected })}
            className="mt-3 flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-dashed border-line text-sm text-muted"
          >
            <TrackEditor
              {...editor}
              insert={{ day: selected }}
              signature={signature}
            />
          </div>
        )}
      </div>
    </>
  );
}

export function TripHeader({
  initial,
  date,
  saved,
  busy,
  menu,
}: {
  initial: Trip;
  date?: string;
  saved: (t: Trip) => void;
  busy: (v: boolean) => void;
  menu: React.ReactNode;
}) {
  const [trip, setTrip] = useState<Draft>({
    ...initial,
    destinations: initial.destinations ?? [],
  });
  const current = useRef(trip);
  const id = useRef(initial.id);
  const uploaded = useRef<File | undefined>(undefined);
  const queue = useRef(Promise.resolve());
  const revision = useRef(0);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState("");
  const [extra, setExtra] = useState(false);
  const [filter, setFilter] = useState("all");
  const [choice, setChoice] = useState(date);
  const today = localDay(trip.timeZone, new Date());
  const { startDate: start, endDate: end, destinations: cities } = trip;
  const editable = !trip.maintenance && (trip.owned || !!trip.canEditTracks);
  const nights = dayDiff(start, end);
  const selected =
    choice && validDate(choice) && choice >= start && choice <= end
      ? choice
      : today < start
        ? start
        : today > end
          ? end
          : today;
  useEffect(() => {
    if (!pending && !problem) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pending, problem]);
  useEffect(() => {
    if (!id.current || pending || problem) return;
    const url = new URL(location.href);
    if (url.searchParams.get("date") !== selected) {
      url.searchParams.set("date", selected);
      history.replaceState(null, "", url);
    }
  }, [selected, pending, problem, initial.id]);
  function update(patch: Partial<Draft>) {
    const next = { ...current.current, ...patch };
    current.current = next;
    setTrip(next);
    setProblem("");
    setPending(true);
    busy(true);
    const ticket = ++revision.current;
    queue.current = queue.current.then(async () => {
      if (ticket !== revision.current) return;
      try {
        const form = new FormData();
        form.set("destinations", JSON.stringify(next.destinations));
        form.set("timeZone", next.timeZone);
        form.set("draft", "1");
        if (next.city && !next.destinations.length) form.set("legacy", "1");
        form.set("startDate", next.startDate);
        form.set("endDate", next.endDate);
        form.set("emoji", next.emoji);
        if (next.photo && uploaded.current !== next.photo)
          form.set("image", next.photo);
        else if (next.hasImage) form.set("keepImage", "1");
        const response = await fetch(
          id.current ? "/api/trips/" + id.current : "/api/trips",
          { method: id.current ? "PATCH" : "POST", body: form },
        );
        const data = await response.json();
        if (!response.ok)
          throw new Error(data.error || "Could not save changes.");
        if (!id.current) {
          id.current = data.id;
          if (location.pathname === "/trips/new")
            history.replaceState(
              null,
              "",
              "/trips/" + data.id + location.search,
            );
        }
        uploaded.current = next.photo;
        saved({ ...next, id: id.current });
      } catch (e) {
        if (ticket === revision.current)
          setProblem(e instanceof Error ? e.message : "Changes not saved.");
      } finally {
        if (ticket === revision.current) {
          setPending(false);
          busy(false);
        }
      }
    });
  }
  function places(rows: Destination[]) {
    const first = rows[0];
    if (!first) return;
    setExtra(false);
    update({
      destinations: rows,
      city: first.city,
      country: first.country,
      timeZone: first.timeZone,
    });
  }
  const displayed = { ...trip, id: initial.id };
  const legacy =
    !cities.length && trip.city ? trip.city + ", " + trip.country : undefined;
  const rows: (Destination | undefined)[] = [...cities];
  if (!cities.length || extra) rows.push(undefined);
  return (
    <>
      <div className="trip-header relative min-w-0">
        <GlassSurface radius={28} />
        <header className="absolute top-3 right-3 z-10 flex items-center justify-end gap-2">
          <span
            role="status"
            className="rounded-full bg-white px-2 py-1 text-label text-muted empty:hidden"
          >
            {pending ? "Saving…" : problem ? "Not saved" : ""}
          </span>
          {initial.id && !trip.maintenance && <Comments trip={displayed} />}
          {!pending && !trip.maintenance && menu}
        </header>
        <Gallery
          trip={displayed}
          change={(emoji, photo) => update({ emoji, photo, hasImage: !!photo })}
        />
        {trip.maintenance && (
          <p role="status" className="relative px-4 pt-3 text-sm text-muted">
            Read-only while the trip database is updated. Editing, photos and
            comments are temporarily unavailable.
          </p>
        )}
        {problem && (
          <p role="alert" className="my-2 text-sm text-red-800">
            {problem}{" "}
            <button className="underline" onClick={() => update({})}>
              Retry
            </button>
          </p>
        )}
        <div className="relative z-[2] px-4 pt-3 pb-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <h1 className="sr-only">
                {cities.map((c) => c.city).join(" → ") ||
                  trip.city ||
                  "New Trip"}
              </h1>
              {rows.map((city, i) => (
                <div
                  className="flex items-center"
                  key={(city?.cityId ?? "empty") + "-" + i}
                >
                  <div className="min-w-0 flex-1">
                    {editable ? (
                      <CityDropdown
                        city={city}
                        legacy={legacy}
                        onChange={(value) => {
                          const changed = [...cities];
                          changed[i] = value;
                          places(changed);
                        }}
                      />
                    ) : (
                      <p className="text-[28px] leading-[34px] font-normal">
                        {city
                          ? city.city + ", " + city.country
                          : legacy || "Untitled Trip"}
                      </p>
                    )}
                  </div>
                  {editable && i > 0 && city && (
                    <button
                      className="grid size-11 place-items-center"
                      aria-label={"Move city " + (i + 1) + " up"}
                      onClick={() => {
                        const changed = [...cities];
                        changed.splice(i, 1);
                        changed.splice(i - 1, 0, city);
                        places(changed);
                      }}
                    >
                      <ArrowUp size={15} />
                    </button>
                  )}
                  {editable && (cities.length > 1 || (!city && extra)) && (
                    <button
                      className="grid size-11 place-items-center"
                      aria-label={"Remove city " + (i + 1)}
                      onClick={() =>
                        city
                          ? places(cities.filter((_, j) => j !== i))
                          : setExtra(false)
                      }
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>
              ))}
              {editable && cities.length > 0 && !extra && (
                <button
                  className="min-h-11 text-label text-accent hover:underline"
                  onClick={() => setExtra(true)}
                >
                  + Add city
                </button>
              )}
            </div>
            <span
              className={`glass-pill mt-1 shrink-0 rounded-full bg-neutral-pill px-3 py-2 text-xs font-semibold ${trip.startDate > today ? "countdown" : ""}`}
            >
              {status(trip, today)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-label text-muted">
            <div className="flex items-center gap-1">
              <CalendarDays size={14} />
              {[start, end].map((day, i) => {
                const label = i ? "End date" : "Start date";
                const text =
                  i && start.slice(0, 7) === end.slice(0, 7)
                    ? Number(day.slice(-2)) + ", " + day.slice(0, 4)
                    : fmt(day, {
                        month: "short",
                        day: "numeric",
                        year:
                          i || start.slice(0, 4) !== end.slice(0, 4)
                            ? "numeric"
                            : undefined,
                      });
                return (
                  <span key={i} className="inline-flex min-h-11 items-center">
                    {i ? " – " : ""}
                    {editable ? (
                      <DatePicker
                        label={label}
                        value={day}
                        onChange={(val) => {
                          setChoice(
                            selected >= (i ? start : val) &&
                              selected <= (i ? val : end)
                              ? selected
                              : val,
                          );
                          update(
                            i
                              ? {
                                  endDate: val,
                                  startDate: val < start ? val : start,
                                }
                              : {
                                  startDate: val,
                                  endDate: val > end ? val : end,
                                },
                          );
                        }}
                      >
                        <button
                          type="button"
                          aria-label={label}
                          value={day}
                          className="min-h-11 rounded-xl px-1 hover:bg-neutral-pill"
                        >
                          {text}
                        </button>
                      </DatePicker>
                    ) : (
                      text
                    )}
                  </span>
                );
              })}
            </div>
            <span>
              {nights} {nights === 1 ? "night" : "nights"}
            </span>
            <details className="relative max-sm:basis-full">
              <summary className="flex cursor-pointer items-center gap-1">
                <span className="glass-pill rounded-full bg-orange-50 p-1 text-[10px] font-bold text-ink">
                  {trip.travelers[0]?.slice(0, 2).toUpperCase()}
                </span>
                {trip.travelers.length > 1 && (
                  <span className="glass-pill -ml-2 rounded-full bg-canvas p-1 text-[10px]">
                    +{trip.travelers.length - 1}
                  </span>
                )}
                {trip.travelers.length}{" "}
                {trip.travelers.length === 1 ? "traveler" : "travelers"}
              </summary>
              <p className="glass absolute left-0 z-10 w-40 sm:right-0 sm:left-auto rounded-xl bg-surface p-3 shadow-card wrap-anywhere">
                {trip.travelers.join(", ")}
              </p>
            </details>
          </div>
        </div>
      </div>
      <Days
        cities={initial.destinations ?? []}
        changed={(day, tracks, gallery, dates) => {
          const next = {
            ...current.current,
            id: initial.id,
            ...dates,
            tracks,
            gallery: gallery ?? current.current.gallery,
          };
          current.current = next;
          setTrip(next);
          saved(next);
          setChoice(day);
          setFilter("all");
        }}
        tripId={initial.id}
        zone={trip.timeZone}
        editable={!!initial.id && !pending && !problem && editable}
        filter={filter}
        setFilter={setFilter}
        start={start}
        end={end}
        selected={selected}
        select={setChoice}
        tracks={trip.tracks ?? []}
      />
    </>
  );
}
