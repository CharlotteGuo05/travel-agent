import { serverSetting } from "./environment";
import {
  forecastDays,
  type DailyWeather,
  type Period,
} from "../../features/trip/weather";
import type { Destination } from "../../features/trip/places";

type Part = {
  weatherCondition?: { type?: string; description?: { text?: string } };
  precipitation?: { probability?: { percent?: number } };
};
type Temperature = { degrees?: number; unit?: string };
type Day = {
  displayDate?: { year: number; month: number; day: number };
  minTemperature?: Temperature;
  maxTemperature?: Temperature;
  daytimeForecast?: Part;
  nighttimeForecast?: Part;
  fullDayForecast?: Part;
};
function period(label: Period["label"], part?: Part): Period[] {
  const text = part?.weatherCondition?.description?.text;
  if (typeof text !== "string" || !text.trim()) return [];
  const chance = part?.precipitation?.probability?.percent;
  return [
    {
      label,
      text,
      type: part?.weatherCondition?.type ?? "",
      chance:
        typeof chance === "number" && chance >= 0 && chance <= 100
          ? chance
          : undefined,
    },
  ];
}
function celsius(value?: Temperature) {
  return value?.unit === "CELSIUS" &&
    typeof value.degrees === "number" &&
    Number.isFinite(value.degrees)
    ? value.degrees
    : null;
}
export function parseForecast(days: Day[]): DailyWeather[] {
  return days.flatMap((day) => {
    const d = day?.displayDate;
    const low = celsius(day?.minTemperature),
      high = celsius(day?.maxTemperature);
    if (
      !d ||
      ![d.year, d.month, d.day].every(Number.isInteger) ||
      low === null ||
      high === null ||
      low > high
    )
      return [];
    // Google supplies a full-day period instead of day/night in Japan and Korea.
    const periods = [
      ...period("Day", day.daytimeForecast),
      ...period("Night", day.nighttimeForecast),
    ];
    if (!periods.length)
      periods.push(...period("All day", day.fullDayForecast));
    if (!periods.length) return [];
    const date = [
      d.year,
      String(d.month).padStart(2, "0"),
      String(d.day).padStart(2, "0"),
    ].join("-");
    return [{ date, low: Math.round(low), high: Math.round(high), periods }];
  });
}
export function forecastUrl({
  latitude,
  longitude,
}: Pick<Destination, "latitude" | "longitude">) {
  const query = new URLSearchParams({
    "location.latitude": String(latitude),
    "location.longitude": String(longitude),
    days: String(forecastDays),
    pageSize: String(forecastDays),
    unitsSystem: "METRIC",
    languageCode: "en",
  });
  return "https://weather.googleapis.com/v1/forecast/days:lookup?" + query;
}
export async function googleForecast(city: Destination) {
  const key =
    serverSetting("GOOGLE_WEATHER_API_KEY")?.trim() ||
    serverSetting("GOOGLE_PLACES_API_KEY")?.trim();
  if (!key) return null;
  try {
    const response = await fetch(forecastUrl(city), {
      headers: { "X-Goog-Api-Key": key },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(6500),
    });
    if (!response.ok) {
      if (process.env.NODE_ENV === "development")
        console.warn("[weather] Google Weather API", response.status);
      return null;
    }
    const { forecastDays: days } = await response.json();
    if (!Array.isArray(days)) return null;
    const forecast = parseForecast(days);
    return forecast.length ? forecast : null;
  } catch {
    return null;
  }
}
