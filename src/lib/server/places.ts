import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Destination } from "../../features/trip/places";

// GeoNames cities1000 (CC BY 4.0). Load once on the server, not in the browser bundle.
function loadPlaces() {
  const regions = new Intl.DisplayNames("en", { type: "region" });
  const countries = new Map<string, string>();
  const index = [];
  const byId = new Map<number, string>();
  const text = readFileSync(
    join(
      process.cwd(),
      "node_modules/cities-1000-structured/dist/cities1000.txt",
    ),
    "utf8",
  );
  for (const line of text.split("\n")) {
    const fields = line.split("\t");
    const code = fields[8];
    if (!code || !/^[A-Z]{2}$/.test(code) || !fields[17]) continue;
    if (!countries.has(code)) {
      countries.set(code, regions.of(code) ?? code);
    }
    index.push({
      code,
      line,
      name: fields[1].toLowerCase(),
      ascii: fields[2].toLowerCase(),
      aliases: "," + fields[3].toLowerCase() + ",",
      population: Number(fields[14]),
    });
    byId.set(Number(fields[0]), line);
  }
  return { countries, index, byId };
}
let cache: ReturnType<typeof loadPlaces> | undefined;
const places = () => (cache ??= loadPlaces());

export function countries() {
  return Array.from(places().countries, ([code, name]) => ({
    code,
    name,
  })).sort((a, b) => a.name.localeCompare(b.name, "en"));
}

function unpack(fields: string[]): Destination {
  const code = fields[8];
  return {
    cityId: Number(fields[0]),
    city: fields[1],
    countryCode: code,
    country: places().countries.get(code)!,
    region: fields[10],
    latitude: Number(fields[4]),
    longitude: Number(fields[5]),
    timeZone: fields[17],
  };
}

export function searchCities(code: string, query: string) {
  const needle = query.trim().toLowerCase();
  const matches = [];
  const alias = "," + needle + ",";
  for (const row of places().index) {
    if (code && row.code !== code) continue;
    const { name, ascii } = row;
    const score =
      name === needle || ascii === needle
        ? 3
        : name.startsWith(needle) || ascii.startsWith(needle)
          ? 2
          : needle && row.aliases.includes(alias)
            ? 1
            : 0;
    if (score) matches.push({ row, score });
  }
  return matches
    .sort((a, b) => b.score - a.score || b.row.population - a.row.population)
    .slice(0, 40)
    .map((m) => unpack(m.row.line.split("\t")));
}

function validZone(zone: unknown) {
  if (typeof zone !== "string" || (zone !== "UTC" && !zone.includes("/")))
    return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}
export function resolveDestinations(value: unknown): Destination[] | null {
  if (!Array.isArray(value) || !value.length) return null;
  const resolved: Destination[] = [];
  for (const item of value) {
    if (!item || !Number.isInteger(item.cityId)) return null;
    const row = places().byId.get(item.cityId);
    if (!row) return null;
    const city = unpack(row.split("\t"));
    if (city.countryCode !== item.countryCode) return null;
    if (!validZone(item.timeZone)) return null;
    resolved.push({ ...city, timeZone: item.timeZone });
  }
  return resolved;
}
