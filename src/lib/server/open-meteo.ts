import type { Destination } from "../../features/trip/places";
import { fallbackDays, type DailyWeather } from "../../features/trip/weather";

type Daily = {
  time: string[];
  weather_code: (number | null)[];
  temperature_2m_min: (number | null)[];
  temperature_2m_max: (number | null)[];
  precipitation_probability_max?: (number | null)[];
};
function condition(code: number) {
  if (code === 0) return "Clear";
  if (code === 1) return "Mostly clear";
  if (code === 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if ([45, 48].includes(code)) return "Fog";
  if ([51, 53, 55].includes(code)) return "Drizzle";
  if ([56, 57].includes(code)) return "Freezing drizzle";
  if ([61, 63, 65].includes(code)) return "Rain";
  if ([66, 67].includes(code)) return "Freezing rain";
  if ([71, 73, 75, 77].includes(code)) return "Snow";
  if ([80, 81, 82].includes(code)) return "Rain showers";
  if ([85, 86].includes(code)) return "Snow showers";
  if ([95, 96, 99].includes(code)) return "Thunderstorms";
}
export function parseMeteo(data: Daily): DailyWeather[] {
  if (!Array.isArray(data?.time)) return [];
  return data.time.flatMap((date, i) => {
    const low = data.temperature_2m_min?.[i],
      high = data.temperature_2m_max?.[i],
      code = data.weather_code?.[i];
    const chance = data.precipitation_probability_max?.[i];
    if (
      code == null ||
      low == null ||
      high == null ||
      !Number.isFinite(low) ||
      !Number.isFinite(high) ||
      low > high
    )
      return [];
    const text = condition(code);
    if (!text) return [];
    return [
      {
        date,
        low: Math.round(low),
        high: Math.round(high),
        periods: [
          {
            label: "All day",
            text,
            type: text.toUpperCase().replaceAll(" ", "_"),
            chance:
              typeof chance === "number" && chance >= 0 && chance <= 100
                ? chance
                : undefined,
          },
        ],
      },
    ];
  });
}
export async function meteoForecast(city: Destination) {
  const params = new URLSearchParams({
    latitude: String(city.latitude),
    longitude: String(city.longitude),
    timezone: city.timeZone,
    forecast_days: String(fallbackDays),
    temperature_unit: "celsius",
    daily:
      "weather_code,temperature_2m_min,temperature_2m_max,precipitation_probability_max",
  });
  try {
    const response = await fetch(
      "https://api.open-meteo.com/v1/forecast?" + params,
      {
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(6000),
      },
    );
    if (!response.ok) return null;
    const days = parseMeteo((await response.json()).daily);
    return days.length ? days : null;
  } catch {
    return null;
  }
}
