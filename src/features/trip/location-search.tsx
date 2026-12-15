import { useState, useEffect } from "react";
import { MapPin, Search } from "lucide-react";
type Place = { id: string; name: string; area: string };
export function LocationSearch({
  tripId,
  airport,
  value,
  onChange,
}: {
  tripId: string;
  airport: boolean;
  value: string;
  onChange: (text: string, id: string) => void;
}) {
  const [query, search] = useState("");
  const [places, show] = useState<Place[]>([]);
  const [message, notify] = useState("");
  useEffect(() => {
    if (query.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = await fetch("/api/trips/" + tripId + "/places", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ input: query, airport }),
          signal: controller.signal,
        });
        if (!r.ok) throw Error();
        const { places } = await r.json();
        if (controller.signal.aborted) return;
        show(places);
        notify(
          places.length ? "" : "No matches. You can keep the name you typed.",
        );
      } catch {
        if (!controller.signal.aborted)
          notify("Search unavailable. You can still type a location.");
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, tripId, airport]);
  function change(text: string, id = "") {
    show([]);
    notify("");
    search(id ? "" : text.trim());
    onChange(text, id);
  }
  return (
    <div className="min-w-0">
      <label className="flex items-center gap-3 rounded-xl border border-line px-4 py-2 focus-within:ring-2">
        <Search size={18} className="shrink-0 text-muted" />
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-muted">
            {airport ? "Departure airport" : "Location name"}
          </span>
          <input
            autoComplete="off"
            maxLength={250}
            aria-label="Location"
            className="w-full min-w-0 text-base outline-none"
            value={value}
            placeholder={
              airport
                ? "Search airports or skip"
                : "Search places or type a name"
            }
            onChange={(e) => change(e.target.value)}
          />
        </span>
      </label>
      {message && (
        <p role="status" className="mt-2 text-sm text-muted">
          {message}
        </p>
      )}
      {places.length > 0 && (
        <div className="glass-widget mt-2 rounded-2xl border border-line bg-surface p-2 shadow-lg">
          {places.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => change(p.name, p.id)}
              className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-canvas"
            >
              <MapPin className="shrink-0" size={17} />
              <span className="min-w-0 wrap-anywhere">
                {p.name}
                <span className="block text-xs text-muted">{p.area}</span>
              </span>
            </button>
          ))}
          <div
            translate="no"
            className="px-2 text-right font-sans text-xs font-medium whitespace-nowrap text-[#5e5e5e]"
          >
            Google Maps
          </div>
        </div>
      )}
    </div>
  );
}
