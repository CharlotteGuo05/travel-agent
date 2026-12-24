"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  LocateFixed,
  Map as MapIcon,
  Plane,
  BedDouble,
  Utensils,
  Ticket,
  MapPin,
  X,
} from "lucide-react";
import { createPortal } from "react-dom";
import { createMap, draw, loadMaps, resolver } from "./google";
import { TravelOptions } from "./travel-options";
import { groups, mapsLink, type Located, type Stop } from "./stops";

const icons: Record<string, typeof MapPin> = {
  flight: Plane,
  hotel: BedDouble,
  restaurant: Utensils,
  activity: MapPin,
  reservation: Ticket,
};
function Pin({ kind }: { kind: string }) {
  const Icon = icons[kind] ?? MapPin;
  return (
    <Icon data-kind={kind} size={18} strokeWidth={2.2} aria-hidden="true" />
  );
}
type Layer = ReturnType<typeof draw>;
type Status = {
  key: string;
  points: Located[];
  layer?: Layer;
  error?: boolean;
  slow?: boolean;
};
const control =
  "glass-pill inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-medium";
export function TripMap({
  stops,
  day,
  tripId,
}: {
  tripId: string;
  stops: Stop[];
  day: string;
}) {
  const [collapsed, collapse] = useState(false);
  const [lookup] = useState(resolver);
  const [retry, setRetry] = useState(0);

  const [selection, select] = useState<{
    key: string;
    items: Located[];
    origin?: Located;
    destination?: Located;
  }>();
  const [status, setStatus] = useState<Status>();
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<ReturnType<typeof createMap> | null>(null);
  // Header autosaves and unrelated renders must not reload Maps or bill another lookup.
  const encoded = JSON.stringify(stops);
  const key = day + ":" + retry + ":" + encoded;
  const current = status?.key === key ? status : undefined;
  const activeSelection = selection?.key === key ? selection : undefined;
  const selected = activeSelection?.items;
  const origin = activeSelection?.origin,
    destination = activeSelection?.destination;
  const multiple = current && groups(current.points).length > 1;
  const layer = current?.layer;
  // The loading viewport is collapsed. Allow Maps to process its resize
  // before fitting this day's pins, then preserve manual pans and zooms.
  useLayoutEffect(() => {
    const container = host.current;
    if (!container || !layer) return;
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!container.clientWidth || !container.clientHeight) return;
        observer.disconnect();
        layer.fit();
      });
    });
    observer.observe(container);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [layer]);
  useEffect(() => {
    const container = host.current;
    const planned: Stop[] = JSON.parse(encoded);
    if (!container || !planned.length) return;
    let active = true;
    let overlay: Layer | undefined;
    const w = window as Window & { gm_authFailure?: () => void };
    const previous = w.gm_authFailure;
    const timer = window.setTimeout(() => {
      if (active) setStatus({ key, points: [], slow: true });
    }, 10000);
    function fail() {
      clearTimeout(timer);
      if (!active) return;
      active = false;
      overlay?.dispose();
      canvas.current = null;
      container?.replaceChildren();
      setStatus({ key, points: [], error: true });
    }
    w.gm_authFailure = fail;
    async function show() {
      const sdk = await loadMaps();
      if (!active) return;
      const points = await lookup(sdk, planned, () => active);
      if (!active || !container) return;
      if (!points.length) return fail();
      const map = (canvas.current ??= createMap(sdk, container));
      overlay = draw(sdk, map, points, (items) => {
        if (active)
          select((previous) => {
            const start =
              previous?.key === key && !previous.destination
                ? previous.origin
                : undefined;
            if (!start) return { key, items };
            const target = items[0];
            if (start.lat === target.lat && start.lng === target.lng)
              return previous;
            return { key, items, origin: start, destination: target };
          });
      });
      clearTimeout(timer);
      setStatus({ key, points, layer: overlay });
    }
    void show().catch(fail);
    return () => {
      clearTimeout(timer);
      active = false;
      overlay?.dispose();
      if (w.gm_authFailure === fail) w.gm_authFailure = previous;
    };
  }, [encoded, key, lookup]);
  const incomplete = current && current.points.length < stops.length;
  return (
    <section
      aria-label="Trip map"
      data-collapsed={collapsed}
      data-ready={layer ? "" : undefined}
      className="trip-map glass-widget min-w-0 rounded-card p-2"
    >
      <div className="flex min-h-11 items-center gap-2 px-2">
        <h3 className="mr-auto flex items-center gap-2 text-sm font-semibold">
          <MapIcon size={17} className="text-accent" />
          Map
        </h3>
        {layer && (
          <button
            type="button"
            className={control + " w-11"}
            data-fit
            aria-label="Fit all stops"
            onClick={layer.fit}
          >
            <LocateFixed size={16} />
          </button>
        )}
        <button
          type="button"
          className="map-toggle size-11 place-items-center rounded-full hover:bg-neutral-pill"
          aria-expanded={!collapsed}
          aria-label={collapsed ? "Show map" : "Hide map"}
          onClick={() => collapse(!collapsed)}
        >
          <ChevronDown size={18} className={collapsed ? "" : "rotate-180"} />
        </button>
      </div>
      <div
        className={
          layer
            ? "map-viewport mt-2 overflow-hidden rounded-[20px]"
            : "relative h-0 overflow-hidden"
        }
      >
        <div
          ref={host}
          className="map-canvas h-64 w-full sm:h-80"
          aria-hidden={!layer}
        />
      </div>
      {!stops.length ? (
        <p className="px-2 pb-2 text-sm text-muted">
          Add a location to see the map
        </p>
      ) : !current ? (
        <p role="status" className="px-2 pb-2 text-sm text-muted">
          Locating stops…
        </p>
      ) : incomplete ? (
        <div className="flex items-center justify-between gap-2 px-2 py-1 text-sm text-muted">
          <span>
            {current.slow
              ? "Map is still loading…"
              : current.error
                ? "Map unavailable."
                : "Some stops could not be located."}
          </span>
          <button
            type="button"
            className={control}
            onClick={() => setRetry(retry + 1)}
          >
            Retry map
          </button>
        </div>
      ) : null}
      {layer?.pins.map(({ node, kinds }, i) =>
        createPortal(
          <>
            {kinds.map((kind) => (
              <Pin key={kind} kind={kind} />
            ))}
          </>,
          node,
          String(i),
        ),
      )}
      {layer && selected && (
        <div className="map-details glass glass-sheet relative mt-2 grid gap-3 rounded-2xl p-3 pr-12 text-sm">
          <button
            type="button"
            className="absolute top-1 right-1 grid size-11 place-items-center"
            aria-label="Close stop details"
            onClick={() => select(undefined)}
          >
            <X size={17} />
          </button>
          {origin ? (
            <div className="col-span-full grid min-w-0 gap-2">
              <strong className="wrap-anywhere">
                {origin.name}
                {destination && " → " + destination.name}
              </strong>
              {destination ? (
                <div className="-mr-9">
                  <TravelOptions
                    tripId={tripId}
                    day={day}
                    leg={{ from: origin, to: destination }}
                    points={[origin, destination]}
                  />
                </div>
              ) : (
                <span role="status" className="text-muted">
                  Select another pin on the map.
                </span>
              )}
            </div>
          ) : (
            selected.map((stop) => (
              <div key={stop.number} className="grid gap-1 wrap-anywhere">
                <strong>{stop.name}</strong>
                <span className="text-xs text-muted">
                  {[stop.event, stop.time || "Anytime"]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                {stop.address && (
                  <span className="text-muted">{stop.address}</span>
                )}
                <a
                  className="flex min-h-11 items-center gap-1 font-medium text-accent"
                  href={mapsLink(stop)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open in Google Maps <ArrowUpRight size={15} />
                </a>
                <button
                  type="button"
                  disabled={!multiple}
                  className={control + " baby-action w-fit disabled:opacity-50"}
                  onClick={() => select({ key, items: selected, origin: stop })}
                >
                  Travel to
                </button>
                {!multiple && (
                  <span className="text-xs text-muted">
                    Add another location to compare routes.
                  </span>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
}
