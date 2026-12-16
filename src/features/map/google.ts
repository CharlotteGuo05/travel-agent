import { groups, segments, type Located, type Stop } from "./stops";

// The SDK is optional. Keep the browser boundary small and never send a Track to Maps.
type Point = { lat: number; lng: number };
type PlaceData = {
  id: string;
  location?: { lat(): number; lng(): number };
  formattedAddress?: string;
  fetchFields(options: { fields: string[] }): Promise<unknown>;
};
type Canvas = {
  fitBounds(bounds: unknown, padding: number): void;
  setCenter(point: Point): void;
  setZoom(level: number): void;
};
type Marker = HTMLElement & { map: Canvas | null };
type Line = { setMap(map: Canvas | null): void };
type SDK = {
  importLibrary(name: string): Promise<unknown>;
  Map: new (host: HTMLElement, options: object) => Canvas;
  LatLngBounds: new () => { extend(point: Point): void };
  marker: { AdvancedMarkerElement: new (options: object) => Marker };
  Polyline: new (options: object) => Line;
  SymbolPath: { FORWARD_CLOSED_ARROW: number };
  places: {
    Place: {
      new (options: { id: string }): PlaceData;
      searchByText(options: object): Promise<{ places: PlaceData[] }>;
    };
  };
};
type MapsWindow = Window & {
  google?: { maps?: SDK };
  tripMapReady?: () => void;
  gm_authFailure?: () => void;
};
let loading: Promise<SDK> | undefined;
function timeout<T>(task: Promise<T>) {
  let timer: number;
  return Promise.race([
    task,
    new Promise<never>((_, reject) => {
      timer = window.setTimeout(() => reject(Error("Maps timed out")), 10000);
    }),
  ]).finally(() => clearTimeout(timer));
}
async function load() {
  const w = window as MapsWindow;
  if (!w.google?.maps?.importLibrary) {
    const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim();
    if (!key) throw Error("Missing map key");
    const script = document.createElement("script");
    script.async = true;
    script.src =
      "https://maps.googleapis.com/maps/api/js?" +
      new URLSearchParams({
        key,
        loading: "async",
        callback: "tripMapReady",
        v: "weekly",
      });
    try {
      await timeout(
        new Promise<void>((resolve, reject) => {
          w.tripMapReady = resolve;
          script.onerror = () => reject(Error("Maps unavailable"));
          document.head.append(script);
        }),
      );
    } catch (error) {
      script.remove();
      throw error;
    } finally {
      delete w.tripMapReady;
    }
  }
  const sdk = w.google?.maps;
  if (!sdk) throw Error("Maps unavailable");
  await timeout(
    Promise.all(
      ["maps", "marker", "places"].map((name) => sdk.importLibrary(name)),
    ),
  );
  return sdk;
}
export function loadMaps() {
  return (loading ??= load().catch((error) => {
    loading = undefined;
    throw error;
  }));
}
type Position = Point & { placeId: string; address: string };
async function resolve(sdk: SDK, stop: Stop): Promise<Position> {
  const fields = ["id", "location", "formattedAddress"];
  const Place = sdk.places.Place;
  let place: PlaceData;
  if (stop.airport) {
    const result = await Place.searchByText({
      textQuery: stop.airport + " airport",
      includedType: "airport",
      useStrictTypeFiltering: true,
      maxResultCount: 1,
      fields,
    });
    place = result.places[0];
  } else {
    place = new Place({ id: stop.placeId });
    await place.fetchFields({ fields });
  }
  const lat = place?.location?.lat(),
    lng = place?.location?.lng();
  if (
    lat == null ||
    lng == null ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng)
  )
    throw Error("Missing coordinates");
  return {
    lat,
    lng,
    address: place.formattedAddress ?? "",
    placeId: place.id || stop.placeId,
  };
}
export function resolver() {
  const cache = new Map<string, Promise<Position>>();
  return async (sdk: SDK, stops: Stop[], active: () => boolean) => {
    const results: Located[] = [];
    let next = 0;
    async function worker() {
      while (active() && next < stops.length) {
        const stop = stops[next++];
        const key = stop.airport
          ? "airport:" + stop.airport
          : "place:" + stop.placeId;
        let task = cache.get(key);
        if (!task) {
          task = timeout(resolve(sdk, stop)).catch((error) => {
            cache.delete(key);
            throw error;
          });
          cache.set(key, task);
        }
        try {
          results.push({ ...stop, ...(await task) });
        } catch {
          /* Keep the remaining stops usable. */
        }
      }
    }
    await Promise.all(
      Array.from({ length: Math.min(4, stops.length) }, worker),
    );
    return results.sort((a, b) => a.number - b.number);
  };
}
function point({ lat, lng }: Point) {
  return { lat, lng };
}
export function createMap(sdk: SDK, host: HTMLElement) {
  return new sdk.Map(host, {
    center: { lat: 0, lng: 0 },
    zoom: 2,
    mapId: process.env.NEXT_PUBLIC_GOOGLE_MAP_ID || "DEMO_MAP_ID",
    disableDefaultUI: true,
    zoomControl: true,
    gestureHandling: "cooperative",
    clickableIcons: false,
  });
}
export function draw(
  sdk: SDK,
  map: Canvas,
  stops: Located[],
  choose: (items: Located[]) => void,
) {
  const clusters = groups(stops);
  const bounds = new sdk.LatLngBounds();
  const markers: Marker[] = [];
  const lines: Line[] = [];
  function dispose() {
    for (const marker of markers) marker.map = null;
    for (const line of lines) line.setMap(null);
  }
  function fit() {
    if (clusters.length === 1) {
      map.setCenter(point(stops[0]));
      map.setZoom(15);
    } else map.fitBounds(bounds, 55);
  }
  try {
    for (const group of clusters) {
      const position = point(group[0]);
      bounds.extend(position);
      const marker = new sdk.marker.AdvancedMarkerElement({
        map,
        position,
        gmpClickable: true,
        title: group.map((s) => s.number + ". " + s.name).join(", "),
      });
      markers.push(marker);
      const label = document.createElement("span");
      label.className = "trip-map-pin";
      label.textContent =
        group.length > 2
          ? group[0].number + " +" + (group.length - 1)
          : group.map((s) => s.number).join(" · ");
      marker.append(label);
      marker.addEventListener("gmp-click", () => choose(group));
    }
    for (const { from, to } of segments(stops)) {
      lines.push(
        new sdk.Polyline({
          path: [point(from), point(to)],
          geodesic: true,
          clickable: false,
          strokeColor: "#386995",
          strokeOpacity: 0.78,
          strokeWeight: 2,
          icons: [
            {
              icon: {
                path: sdk.SymbolPath.FORWARD_CLOSED_ARROW,
                scale: 3,
                strokeWeight: 1,
                fillOpacity: 1,
              },
              offset: "50%",
            },
          ],
        }),
      );
    }
    fit();
    return {
      dispose,
      fit,
      hasLines: !!lines.length,
      show: (visible: boolean) =>
        lines.forEach((line) => line.setMap(visible ? map : null)),
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
