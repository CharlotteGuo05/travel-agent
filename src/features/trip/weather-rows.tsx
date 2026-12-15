import { useEffect, useState } from "react";
import type { Destination } from "./places";
import { weatherForDay, weatherUrl, type Forecast } from "./weather";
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
          fill="#4677AC"
          d="M4 20h2v2H4zM10 21h2v2h-2zM16 19h2v2h-2zM20 22h2v2h-2z"
        />
      ) : text === "Thunderstorms" ? (
        <path fill="#E7A122" d="M11 15h5l-3 4h3l-7 5 2-4H8z" />
      ) : text === "Fog" ? (
        <path fill="#67778B" d="M3 19h14v1H3zM7 22h14v1H7z" />
      ) : (
        ["Drizzle", "Rain", "Showers"].includes(text) && (
          <path
            fill="#4779B6"
            d="M5 19h2v3H5zM10 20h2v4h-2zM15 19h2v3h-2zM20 20h2v3h-2z"
          />
        )
      )}
    </svg>
  );
}
function Row({ city, date }: { city: Destination; date: string }) {
  const [data, setData] = useState<Forecast | null>();

  const url = weatherUrl(city);
  const offset = dayDiff(localDay(city.timeZone, new Date()), date);
  const eligible = offset >= 0 && offset < 16;
  useEffect(() => {
    if (!eligible || data !== undefined) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    let live = true;
    fetch(url, {
      signal: controller.signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const { daily } = await r.json();
        if (live) setData(Array.isArray(daily?.time) ? daily : null);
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
  }, [url, eligible, data]);
  const day = data && weatherForDay(data, date);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-label">
      <span className="mr-auto min-w-0 font-semibold wrap-anywhere">
        {city.city}
      </span>
      {day ? (
        <>
          <span className="flex items-center gap-2 text-muted">
            <PixelWeather text={day.text} />
            {day.text}
          </span>
          <span className="font-medium tabular-nums">
            <span className="text-muted">{day.low}°</span> / {day.high}°C
          </span>
        </>
      ) : !eligible ? (
        <span className="text-muted">
          {offset < 0 ? "Past date" : "Forecast available closer to trip"}
        </span>
      ) : data === null ? (
        <button
          className="min-h-11 text-accent"
          onClick={() => {
            setData(undefined);
          }}
        >
          Weather unavailable · Retry
        </button>
      ) : (
        <span className="text-muted">{data ? "No forecast" : "Loading…"}</span>
      )}
    </div>
  );
}
export function WeatherRows({
  cities,
  date,
}: {
  cities: Destination[];
  date: string;
}) {
  const [open, setOpen] = useState(false);
  if (!cities.length) return null;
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
          <PixelWeather text="Partly cloudy" />
          {open ? "Hide weather" : "Show weather"}
        </button>
        <a
          className="grid min-h-11 place-items-center underline"
          href="https://open-meteo.com/"
          rel="noreferrer"
          target="_blank"
        >
          Open-Meteo
        </a>
      </div>
      {open && (
        <div
          aria-live="polite"
          className="divide-y divide-line border-t border-line pb-1"
        >
          {cities.map((city) => (
            <Row
              key={city.cityId + ":" + city.timeZone}
              date={date}
              city={city}
            />
          ))}
        </div>
      )}
    </section>
  );
}
