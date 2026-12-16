"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  LocateFixed,
  Map as MapIcon,
  MoveRight,
  X,
} from "lucide-react";
import { createMap, draw, loadMaps, resolver } from "./google";
import { mapsLink, type Located, type Stop } from "./stops";

type Layer = ReturnType<typeof draw>;
type Status = {
  key: string;
  points: Located[];
  layer?: Layer;
  error?: boolean;
};
const control =
  "glass-pill inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-medium";
export function TripMap({ stops, day }: { stops: Stop[]; day: string }) {
  const [lookup] = useState(resolver);
  const [retry, setRetry] = useState(0);
  const [arrows, setArrows] = useState(true);
  const [selection, select] = useState<{ key: string; items: Located[] }>();
  const [status, setStatus] = useState<Status>();
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<ReturnType<typeof createMap> | null>(null);
  // Header autosaves and unrelated renders must not reload Maps or bill another lookup.
  const encoded = JSON.stringify(stops);
  const key = day + ":" + retry + ":" + encoded;
  const current = status?.key === key ? status : undefined;
  const selected = selection?.key === key ? selection.items : undefined;
  const layer = current?.layer;
  useEffect(() => {
    const container = host.current;
    const planned: Stop[] = JSON.parse(encoded);
    if (!container || !planned.length) return;
    let active = true;
    let overlay: Layer | undefined;
    const w = window as Window & { gm_authFailure?: () => void };
    const previous = w.gm_authFailure;
    function fail() {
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
        if (active) select({ key, items });
      });
      setStatus({ key, points, layer: overlay });
    }
    void show().catch(fail);
    return () => {
      active = false;
      overlay?.dispose();
      if (w.gm_authFailure === fail) w.gm_authFailure = previous;
    };
  }, [encoded, key, lookup]);
  useEffect(() => {
    layer?.show(arrows);
  }, [arrows, layer]);
  const incomplete = current && current.points.length < stops.length;
  return (
    <section
      aria-label="Trip map"
      className="glass-widget mt-4 rounded-card p-2"
    >
      <div className="flex min-h-11 items-center gap-2 px-2">
        <h3 className="mr-auto flex items-center gap-2 text-sm font-semibold">
          <MapIcon size={17} className="text-accent" />
          Map
        </h3>
        {layer?.hasLines && (
          <button
            type="button"
            className={control}
            aria-pressed={arrows}
            onClick={() => setArrows(!arrows)}
          >
            <MoveRight size={16} />
            Arrows
          </button>
        )}
        {layer && (
          <button
            type="button"
            className={control + " w-11"}
            aria-label="Fit all stops"
            onClick={layer.fit}
          >
            <LocateFixed size={16} />
          </button>
        )}
      </div>
      <div
        className={
          layer
            ? "mt-2 overflow-hidden rounded-[20px]"
            : "relative h-0 overflow-hidden"
        }
      >
        <div ref={host} className="h-64 w-full sm:h-80" aria-hidden={!layer} />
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
            {current.error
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
      {layer?.hasLines && arrows && (
        <p className="px-2 pt-2 text-xs text-muted">
          Arrows show the order of timed stops.
        </p>
      )}
      {layer && selected && (
        <div className="relative mt-2 grid gap-3 rounded-2xl bg-surface p-3 pr-12 text-sm">
          <button
            type="button"
            className="absolute top-1 right-1 grid size-11 place-items-center"
            aria-label="Close stop details"
            onClick={() => select(undefined)}
          >
            <X size={17} />
          </button>
          {selected.map((stop) => (
            <div key={stop.number} className="grid gap-1 wrap-anywhere">
              <strong>
                {stop.number}. {stop.name}
              </strong>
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
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
