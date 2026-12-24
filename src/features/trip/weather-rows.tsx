import { dailyCities } from "./daily-weather";
import type { Track } from "./track";
import { useEffect, useState } from "react";
import type { Destination } from "./places";
import {
  fallbackDays,
  forecastDays,
  iconFor,
  type DailyWeather,
} from "./weather";
import { Thermometer, Droplet } from "lucide-react";
import { dayDiff, localDay } from "./model";

function PixelWeather({ text }: { text: string }) {
  const sunny = ["Clear", "Mostly clear", "Partly cloudy"].includes(text);
  return (
    <svg
      aria-hidden="true"
      className="size-6 shrink-0"
      viewBox="0 0 24 24"
      shapeRendering="crispEdges"
    >
      {sunny && (
        <g transform={text === "Clear" ? "translate(4 4)" : undefined}>
          <path
            fill="#E7A122"
            d="M7 0h2v3H7zM7 13h2v3H7zM0 7h3v2H0zM13 7h3v2h-3zM2 2h2v2H2zM12 2h2v2h-2zM2 12h2v2H2zM12 12h2v2h-2z"
          />
          <path
            fill="#FFC447"
            d="M6 4h4v1h1v1h1v4h-1v1h-1v1H6v-1H5v-1H4V6h1V5h1z"
          />
        </g>
      )}
      {text !== "Clear" && (
        <g>
          <path fill="#67778B" d="M3 12h3V9h3V6h8v2h2v4h3v2h1v4H2v-4h1z" />
          <path fill="#E6EEF8" d="M4 14h3v-3h4V8h5v2h1v4h4v2H4z" />
        </g>
      )}
      {text === "Snow" ? (
        <path
          fill="var(--color-accent)"
          d="M4 20h2v2H4zM10 21h2v2h-2zM16 19h2v2h-2zM20 22h2v2h-2z"
        />
      ) : text === "Thunderstorms" ? (
        <path fill="#E7A122" d="M11 15h5l-3 4h3l-7 5 2-4H8z" />
      ) : text === "Fog" ? (
        <path fill="#67778B" d="M3 19h14v1H3zM7 22h14v1H7z" />
      ) : (
        ["Drizzle", "Rain", "Showers"].includes(text) && (
          <path
            fill="var(--color-accent)"
            d="M5 19h2v3H5zM10 20h2v4h-2zM15 19h2v3h-2zM20 20h2v3h-2z"
          />
        )
      )}
    </svg>
  );
}
function useForecast(url: string, enabled: boolean) {
  const [data, setData] = useState<DailyWeather[] | null>();
  useEffect(() => {
    if (!enabled || data !== undefined) return;
    const controller = new AbortController();
    let live = true;
    const timer = setTimeout(() => controller.abort(), 9000);
    fetch(url, {
      signal: controller.signal,
      cache: "no-store",
      referrerPolicy: "no-referrer",
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const { days } = await r.json();
        if (live) setData(Array.isArray(days) ? days : null);
      })
      .catch(() => {
        if (live) setData(null);
      })
      .finally(() => clearTimeout(timer));
    return () => {
      live = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [url, enabled, data]);

  return data;
}
function Row({
  city,
  date,
  tripId,
  retry,
}: {
  city: Destination;
  retry: () => void;
  date: string;
  tripId: string;
}) {
  const offset = dayDiff(localDay(city.timeZone, new Date()), date);
  const eligible = offset >= 0 && offset < fallbackDays;
  const url = "/api/trips/" + tripId + "/weather?cityId=" + city.cityId;
  const useGoogle = eligible && offset < forecastDays;
  const primary = useForecast(url, useGoogle);
  const preferred = useGoogle
    ? primary?.find((d) => d.date === date)
    : undefined;
  const fallback =
    eligible && !preferred && (!useGoogle || primary !== undefined);
  const secondary = useForecast(url + "&provider=open-meteo", fallback);
  const day =
    preferred ??
    (fallback ? secondary?.find((d) => d.date === date) : undefined);
  const loading = (fallback ? secondary : primary) === undefined;
  return (
    <div className="grid gap-1 py-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 font-semibold wrap-anywhere">{city.city}</span>
        {eligible && day && (
          <span className="shrink-0 font-medium tabular-nums">
            <span className="text-muted">L {day.low}°</span> · H {day.high}°C
          </span>
        )}
      </div>
      {!eligible ? (
        <span className="text-xs text-muted">
          {offset < 0 ? "Past date" : "Forecast not available yet"}
        </span>
      ) : day ? (
        day.periods.map((part) => (
          <div
            key={part.label}
            className="flex items-center gap-2 text-label text-muted"
          >
            <span className="w-12 shrink-0">{part.label}</span>
            <PixelWeather text={iconFor(part.type)} />
            <span className="min-w-0 wrap-anywhere">{part.text}</span>
            {part.chance != null && (
              <span
                className="ml-auto inline-flex items-center gap-1 shrink-0 font-medium text-accent tabular-nums"
                title={
                  fallback
                    ? "Peak precipitation probability"
                    : "Precipitation probability"
                }
                aria-label={
                  part.label + " precipitation probability " + part.chance + "%"
                }
              >
                <Droplet size={13} aria-hidden="true" />
                {part.chance}%
              </span>
            )}
          </div>
        ))
      ) : loading ? (
        <span className="text-xs text-muted">Loading…</span>
      ) : (
        <button className="min-h-11 text-left text-accent" onClick={retry}>
          Weather unavailable · Retry
        </button>
      )}
      {eligible && day && (
        <div className="text-right text-xs text-muted">
          {fallback ? (
            <a
              href="https://open-meteo.com/"
              rel="noreferrer"
              target="_blank"
              className="underline"
            >
              Open-Meteo
            </a>
          ) : (
            <span
              translate="no"
              className="font-sans text-[12px] font-medium whitespace-nowrap text-[#5e5e5e]"
            >
              Google Maps
            </span>
          )}
        </div>
      )}
      {eligible && day && !fallback && city.countryCode === "JP" && (
        <small>
          気象データ提供：
          <a
            href="https://jp.weathernews.com/"
            target="_blank"
            rel="noreferrer"
          >
            株式会社ウェザーニューズ
          </a>
        </small>
      )}
      {eligible && day && !fallback && city.countryCode === "KR" && (
        <small>
          날씨 정보 제공:{" "}
          <a
            href="https://kr.weathernews.com/"
            target="_blank"
            rel="noreferrer"
          >
            웨더뉴스
          </a>
        </small>
      )}
    </div>
  );
}
export function WeatherRows({
  tracks,
  cities,
  date,
  tripId,
}: {
  tracks: Track[];
  cities: Destination[];
  date: string;
  tripId: string;
}) {
  const [open, setOpen] = useState(false);
  const [choices, choose] = useState<Record<string, number>>({});
  const [attempts, tryAgain] = useState<Record<number, number>>({});
  const [cycle, reload] = useState(0);
  useEffect(() => {
    if (!open) return;
    let last = Date.now();
    function check() {
      if (!document.hidden && Date.now() - last >= 3600000) {
        last = Date.now();
        reload((v) => v + 1);
      }
    }
    const timer = setInterval(check, 60000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [open]);
  if (!cities.length || !tripId) return null;
  const visits = dailyCities(cities, tracks, date);
  const selected = cities.find((c) => c.cityId === choices[date]);
  const visible = visits.length ? visits : selected ? [selected] : [];
  return (
    <section
      aria-label="Weather"
      className="glass-widget mt-2 rounded-3xl px-4"
    >
      <div className="flex items-center justify-between gap-2 text-xs text-muted">
        <button
          type="button"
          aria-expanded={open}
          className="flex min-h-11 items-center gap-2 font-medium text-accent"
          onClick={() => setOpen(!open)}
        >
          <Thermometer size={17} />
          {open ? "Hide weather" : "Show weather"}
        </button>
      </div>
      {open && (
        <div
          aria-live="polite"
          className="divide-y divide-line border-t border-line pb-1"
        >
          {!visits.length && (
            <fieldset className="py-3">
              <legend className="pt-3 text-sm font-semibold">
                Choose a city for this day
              </legend>
              <div className="flex flex-wrap gap-2">
                {cities.map((city) => (
                  <button
                    type="button"
                    key={city.cityId}
                    aria-pressed={selected?.cityId === city.cityId}
                    className="glass-pill min-h-11 rounded-full px-4 text-sm aria-pressed:bg-baby-blue"
                    onClick={() =>
                      choose((old) => ({ ...old, [date]: city.cityId }))
                    }
                  >
                    {city.city}
                    {cities.some(
                      (c) => c.city === city.city && c.cityId !== city.cityId,
                    ) && ", " + (city.region || city.country)}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted">
                Only changes the forecast. Your itinerary stays the same.
              </p>
            </fieldset>
          )}
          {visible.map((city) => (
            <Row
              key={[
                tripId,
                city.cityId,
                city.timeZone,
                cycle,
                attempts[city.cityId],
              ].join(":")}
              retry={() =>
                tryAgain((old) => ({
                  ...old,
                  [city.cityId]: (old[city.cityId] ?? 0) + 1,
                }))
              }
              tripId={tripId}
              date={date}
              city={city}
            />
          ))}
        </div>
      )}
    </section>
  );
}
