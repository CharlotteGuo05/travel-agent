export const forecastDays = 10;
export const fallbackDays = 16;
export type Period = {
  label: "Day" | "Night" | "All day";
  text: string;
  type: string;
  chance?: number;
};
export type DailyWeather = {
  date: string;
  low: number;
  high: number;
  periods: Period[];
};
export function iconFor(type: string) {
  if (type.includes("THUNDER")) return "Thunderstorms";
  if (/SNOW|FLURR|SLEET|ICE/.test(type)) return "Snow";
  if (/RAIN|DRIZZLE|SHOWER/.test(type)) return "Rain";
  if (/FOG|HAZE|MIST/.test(type)) return "Fog";
  if (type === "CLEAR" || type === "SUNNY") return "Clear";
  if (/PARTLY_CLOUDY|MOSTLY_CLEAR|MOSTLY_SUNNY/.test(type))
    return "Partly cloudy";
  return "Cloudy";
}
