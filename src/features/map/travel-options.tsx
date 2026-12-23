"use client";
import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  PersonWalking,
  TrainFront,
  Car,
  Navigation,
} from "lucide-react";
import {
  travelDuration,
  directions,
  endpoint,
  legKey,
  modes,
  type Mode,
  type Estimates,
  type Leg,
} from "./travel";
import type { Located } from "./stops";

const icons = { Walk: PersonWalking, Transit: TrainFront, Drive: Car };
const failed: Estimates = { Walk: "error", Transit: "error", Drive: "error" };
function routeHint(code: unknown) {
  switch (code) {
    case "MISSING_KEY":
      return "No server key configured for routes.";
    case "SERVICE_DISABLED":
      return "Enable Routes API in the server key’s project.";
    case "API_KEY_SERVICE_BLOCKED":
      return "Allow Routes API on the server key.";
    case "API_KEY_INVALID":
      return "The server API key is invalid.";
    case "API_KEY_IP_ADDRESS_BLOCKED":
    case "API_KEY_HTTP_REFERRER_BLOCKED":
      return "The key restrictions block server requests.";
    case "BILLING_DISABLED":
      return "Billing is disabled for Routes API.";
    case "ACCESS_DENIED":
    case "HTTP_403":
    case "HTTP_401":
      return "Google Routes denied access. Check the server key and project.";
    case "HTTP_429":
    case "RATE_LIMIT_EXCEEDED":
    case "QUOTA_EXCEEDED":
      return "Google Routes usage limit reached.";
    case "HTTP_400":
      return "Google Routes rejected the route request.";
    case "TIMEOUT":
      return "Google Routes timed out.";
    case "NETWORK":
      return "Could not reach Google Routes.";
    default:
      return "Route service unavailable.";
  }
}
type Props = {
  day: string;
  tripId: string;
  leg: Leg;
  report?: (key: string, seconds?: number) => void;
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

function Comparison({
  tripId,
  body,
  leg,
  points,
  report,
}: Props & { body: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<Estimates>();
  const [hint, setHint] = useState("");
  const pref = [
    "travel",
    tripId,
    leg.from.trackId,
    leg.from.event,
    leg.to.trackId,
    leg.to.event,
  ].join(":");
  const [choice, choose] = useState<Mode | undefined>(() => {
    try {
      return points
        ? undefined
        : modes.find((m) => m === localStorage.getItem(pref));
    } catch {
      return undefined;
    }
  });
  const [open, toggle] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  function close() {
    toggle(false);
    trigger.current?.focus();
  }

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
        const result = await response.json().catch(() => null);
        if (controller.signal.aborted) return;
        if (!response.ok) {
          setHint(
            result?.code === "MISSING_KEY"
              ? routeHint(result.code)
              : response.status === 404
                ? "Trip stops changed or unavailable. Refresh the trip."
                : response.status === 401
                  ? "Sign in again to see routes."
                  : response.status === 403
                    ? "Trip request blocked. Check the app origin."
                    : "Trip route request failed (" + response.status + ").",
          );
          setData(failed);
          return;
        }
        const issue = modes.map((m) => result?.issues?.[m]).find(Boolean);
        if (issue) setHint(routeHint(issue));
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
        if (!controller.signal.aborted) {
          setHint("Could not load routes. Check your connection.");
          setData(failed);
        }
      }
    }
    if (report) {
      void load();
      return () => controller.abort();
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
  }, [tripId, body, attempt, report]);
  const mode =
    choice && typeof data?.[choice] === "number"
      ? choice
      : modes.find((m) => typeof data?.[m] === "number");
  const seconds = mode && data?.[mode];
  const key = legKey(leg);
  useEffect(() => {
    report?.(key, typeof seconds === "number" ? seconds : undefined);
    return () => report?.(key, undefined);
  }, [key, report, seconds]);
  const Icon = icons[mode ?? "Walk"];

  return (
    <div
      ref={host}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) close();
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) toggle(false);
      }}
      role="group"
      aria-label={"Travel from " + leg.from.name + " to " + leg.to.name}
      className={
        points || open || hint
          ? "grid min-w-0 gap-1 text-xs"
          : "flex min-w-0 flex-wrap items-center justify-between gap-1 text-xs"
      }
    >
      {!points && (
        <button
          ref={trigger}
          type="button"
          className="glass-pill flex min-h-11 w-fit items-center gap-2 rounded-full px-3 font-semibold text-accent"
          aria-expanded={open}
          aria-label={
            "Travel options · " +
            (mode ?? "") +
            " " +
            (typeof seconds === "number"
              ? travelDuration(Math.ceil(seconds / 60))
              : "")
          }
          onClick={() => toggle(!open)}
        >
          <Icon size={16} />
          {typeof seconds === "number"
            ? travelDuration(Math.ceil(seconds / 60))
            : data
              ? "No route"
              : "Loading…"}
          <ChevronDown size={14} />
        </button>
      )}
      {(points || open) && (
        <div className={points ? "grid grid-cols-3 gap-1.5" : "grid max-w-xs"}>
          {modes.map((m) => {
            const value = data?.[m],
              Icon = icons[m];
            const label =
              typeof value === "number"
                ? travelDuration(Math.ceil(value / 60))
                : value === undefined
                  ? "…"
                  : value === "error"
                    ? "Failed"
                    : "Unavailable";
            return (
              <button
                type="button"
                key={m}
                aria-label={m + " · " + label}
                aria-pressed={mode === m}
                disabled={typeof value !== "number"}
                onClick={() => {
                  choose(m);
                  if (!points) {
                    try {
                      localStorage.setItem(pref, m);
                    } catch {
                      /* Storage may be disabled. */
                    }
                    close();
                  }
                }}
                className={
                  points
                    ? `grid min-h-12 content-center justify-items-center gap-0.5 rounded-2xl px-0.5 py-1 text-xs tabular-nums disabled:text-muted ${mode === m ? "sky-action font-semibold" : "glass-pill"}`
                    : `flex min-h-11 items-center gap-2 text-sm tabular-nums ${mode === m ? "font-semibold text-accent" : "text-muted"}`
                }
              >
                <Icon aria-hidden size={18} className="shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      )}
      {hint && (
        <span role="status" className="text-muted">
          {hint}
        </span>
      )}
      <div
        aria-live="polite"
        className="flex flex-wrap items-center gap-x-2 text-muted"
      >
        {data && modes.some((m) => data[m] === "error") && (
          <button
            type="button"
            className="glass-pill baby-action min-h-11 rounded-full px-3 font-semibold"
            onClick={() => {
              setHint("");
              setData(undefined);
              retry((n) => n + 1);
            }}
          >
            Retry route
          </button>
        )}
        {points && mode && (
          <a
            className="glass-pill baby-action inline-flex min-h-11 items-center gap-1 rounded-full px-3 font-semibold"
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
      {(points || open) && typeof data?.Walk === "number" && (
        <span className="text-[11px] text-muted">
          Walking routes are in beta and may miss sidewalks or paths.
        </span>
      )}
    </div>
  );
}
