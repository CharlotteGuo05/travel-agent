import type { Destination } from "./places";

export type Forecast = {
  time: string[];
  weather_code: (number | null)[];
  temperature_2m_min: (number | null)[];
  temperature_2m_max: (number | null)[];
};
export function weatherUrl(city: Destination) {
  const params = new URLSearchParams({
    latitude: String(city.latitude),
    longitude: String(city.longitude),
    timezone: city.timeZone,
    daily: "weather_code,temperature_2m_min,temperature_2m_max",
    forecast_days: "16",
  });
  return "https://api.open-meteo.com/v1/forecast?" + params;
}
export function condition(code: number) {
  if (code === 0) return "Clear";
  if (code === 1) return "Mostly clear";
  if (code === 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if ([45, 48].includes(code)) return "Fog";
  if ([51, 53, 55, 56, 57].includes(code)) return "Drizzle";
  if ([61, 63, 65, 66, 67].includes(code)) return "Rain";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "Snow";
  if ([80, 81, 82].includes(code)) return "Showers";
  if ([95, 96, 99].includes(code)) return "Thunderstorms";
  return null;
}
export function weatherForDay(data: Forecast, date: string) {
  const i = data.time.indexOf(date);
  if (i < 0) return null;
  const code = data.weather_code?.[i],
    low = data.temperature_2m_min?.[i],
    high = data.temperature_2m_max?.[i];
  if (
    code == null ||
    low == null ||
    high == null ||
    ![code, low, high].every(Number.isFinite)
  )
    return null;
  const text = condition(code);
  return text ? { text, low: Math.round(low), high: Math.round(high) } : null;
}
