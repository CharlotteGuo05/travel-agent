import { serverSetting } from "./environment";
import type { FlightInfo } from "../../features/trip/booking";

type Movement = {
  airport?: { iata?: string; timeZone?: string };
  scheduledTime?: { local?: string };
};
type Flight = {
  number?: string;
  airline?: { name?: string };
  departure?: Movement;
  arrival?: Movement;
};
function local(m?: Movement) {
  const match = m?.scheduledTime?.local?.match(
    /^(\d{4}-\d\d-\d\d)[ T](\d\d:\d\d)/,
  );
  const airport = m?.airport?.iata,
    zone = m?.airport?.timeZone;
  if (!match || !airport || !zone) return;
  return { airport, zone, date: match[1], time: match[2] };
}
export function flightOptions(
  list: Flight[],
  date: string,
  number: string,
): FlightInfo[] {
  return list.flatMap((f) => {
    const a = local(f.departure),
      b = local(f.arrival);
    if (
      !a ||
      !b ||
      a.date !== date ||
      f.number?.replace(/\s/g, "").toUpperCase() !== number
    )
      return [];
    return [
      {
        airline: f.airline?.name || number.slice(0, 2),
        flightNumber: number,
        departure: a.airport,
        arrival: b.airport,
        date,
        time: a.time,
        endDate: b.date,
        endTime: b.time,
        timeZone: a.zone,
        endTimeZone: b.zone,
        title: number + " · " + a.airport + " → " + b.airport,
      },
    ];
  });
}
export async function lookup(date: string, number: string) {
  const key = serverSetting("AERODATABOX_RAPIDAPI_KEY");
  if (!key) return null;
  const host = "aerodatabox.p.rapidapi.com";
  const r = await fetch(
    "https://" +
      host +
      "/flights/number/" +
      encodeURIComponent(number) +
      "/" +
      date,
    {
      headers: { "X-RapidAPI-Key": key, "X-RapidAPI-Host": host },
      redirect: "error",
      signal: AbortSignal.timeout(30000),
      cache: "no-store",
    },
  );
  if (r.status === 204 || r.status === 404) return [];
  if (!r.ok) return null;
  return flightOptions(await r.json(), date, number);
}
