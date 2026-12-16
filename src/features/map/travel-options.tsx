"use client";
import { useEffect, useRef, useState } from "react";
import { Footprints, TrainFront, Car, Navigation } from "lucide-react";
import {
  directions,
  endpoint,
  margin,
  modes,
  type Mode,
  type Estimates,
  type Leg,
} from "./travel";
import type { Located } from "./stops";

const icons = { Walk: Footprints, Transit: TrainFront, Drive: Car };
const failed: Estimates = { Walk: "error", Transit: "error", Drive: "error" };
type Props = {
  day: string;
  tripId: string;
  leg: Leg;
  points?: [Located, Located];
};

export function TravelOptions(props: Props) {
  const {
    day,
    leg: { from, to },
    tripId,
  } = props;
  const body = JSON.stringify({ day, from: endpoint(from), to: endpoint(to) });
  return <Comparison key={tripId + body} body={body} {...props} />;
}

function Comparison({ tripId, body, leg, points }: Props & { body: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<Estimates>();
  const [choice, choose] = useState<Mode>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/trips/" + tripId + "/routes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
          signal: controller.signal,
        });
        if (!response.ok) throw Error();
        const result = await response.json();
        if (!controller.signal.aborted)
          setData(
            modes.every(
              (m) =>
                result[m] === null ||
                result[m] === "error" ||
                (typeof result[m] === "number" && result[m] > 0),
            )
              ? result
              : failed,
          );
      } catch {
        if (!controller.signal.aborted) setData(failed);
      }
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting) || controller.signal.aborted)
          return;
        observer.disconnect();
        void load();
      },
      { rootMargin: "240px" },
    );
    observer.observe(host.current!);
    return () => {
      observer.disconnect();
      controller.abort();
    };
  }, [tripId, body, attempt]);
  const mode =
    choice && typeof data?.[choice] === "number"
      ? choice
      : modes.find((m) => typeof data?.[m] === "number");
  const seconds = mode && data?.[mode];
  const note = typeof seconds === "number" ? margin(leg.gap, seconds) : "";
  return (
    <div
      ref={host}
      role="group"
      aria-label={"Travel from " + leg.from.name + " to " + leg.to.name}
      className="grid min-w-0 gap-1 text-xs"
    >
      <div className="grid grid-cols-3 gap-1.5">
        {modes.map((m) => {
          const value = data?.[m],
            Icon = icons[m];
          return (
            <button
              type="button"
              key={m}
              aria-pressed={mode === m}
              disabled={typeof value !== "number"}
              onClick={() => choose(m)}
              className={`grid min-h-12 content-center justify-items-center gap-0.5 rounded-2xl px-0.5 py-1 text-xs tabular-nums disabled:text-muted ${mode === m ? "sky-action font-semibold" : "glass-pill"}`}
            >
              <span className="inline-flex items-center gap-1">
                <Icon aria-hidden size={14} />
                {m}
              </span>
              <span>
                {typeof value === "number"
                  ? Math.ceil(value / 60) + " min"
                  : value === undefined
                    ? "…"
                    : value === "error"
                      ? "Failed"
                      : "Unavailable"}
              </span>
            </button>
          );
        })}
      </div>
      <div
        aria-live="polite"
        className="flex flex-wrap items-center gap-x-2 text-muted"
      >
        {note && (
          <strong
            className={note.includes("late") ? "text-rose-700" : "text-accent"}
          >
            {note}
          </strong>
        )}
        {data && modes.some((m) => data[m] === "error") && (
          <button
            type="button"
            className="min-h-11 font-semibold text-accent"
            onClick={() => {
              setData(undefined);
              retry((n) => n + 1);
            }}
          >
            Retry route
          </button>
        )}
        {points && mode && (
          <a
            className="inline-flex min-h-11 items-center gap-1 font-semibold text-accent"
            href={directions(...points, mode)}
            target="_blank"
            rel="noreferrer"
          >
            <Navigation size={14} />
            Directions
          </a>
        )}
        <span className="ml-auto whitespace-nowrap text-[12px]">
          Google Maps
        </span>
      </div>
      {typeof data?.Walk === "number" && (
        <span className="text-[11px] text-muted">
          Walking routes are in beta and may miss sidewalks or paths.
        </span>
      )}
    </div>
  );
}
