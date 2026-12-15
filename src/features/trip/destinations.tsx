"use client";
import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Plus, Trash2, ArrowUp } from "lucide-react";
import { Button } from "../../components/ui/primitives";
import type { Destination } from "./places";

const field =
  "block w-full min-w-0 truncate rounded-xl border border-line bg-surface p-3 text-base font-normal disabled:bg-canvas";
const zones = ["UTC", ...Intl.supportedValuesOf("timeZone")];
type Stop = { id: number; code: string; city?: Destination; zone: string };
export const firstStop: Stop = { id: 0, code: "", zone: "" };
type Country = { code: string; name: string };

function CityDropdown({
  code,
  city,
  onChange,
}: {
  code: string;
  city?: Destination;
  onChange: (city?: Destination) => void;
}) {
  const id = useId();
  const [text, setText] = useState(city?.city ?? "");
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<Destination[]>([]);
  const [active, setActive] = useState(0);
  const [message, setMessage] = useState("");
  const query = text;
  useEffect(() => {
    if (!code || !open) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          "/api/places?" + new URLSearchParams({ country: code, q: query }),
          { signal: controller.signal },
        );
        if (!res.ok) throw new Error();
        const data: Destination[] = await res.json();
        if (!controller.signal.aborted) {
          setOptions(data);
          setMessage(
            data.length ? "" : "No matching city. Try a different spelling.",
          );
        }
      } catch {
        if (!controller.signal.aborted)
          setMessage("Couldn’t load cities. Close and try again.");
      }
    }, 100);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [code, query, open]);
  function show() {
    setActive(0);
    setMessage("Loading cities…");
    setOptions([]);
    setOpen(true);
  }
  function choose(value: Destination) {
    setText(value.city);
    onChange(value);
    setOpen(false);
  }
  function move(index: number) {
    setActive(index);
    document
      .getElementById(id + "-" + index)
      ?.scrollIntoView({ block: "nearest" });
  }
  return (
    <div className="relative min-w-0">
      <label htmlFor={id}>City</label>
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={id + "-list"}
        aria-autocomplete="list"
        aria-activedescendant={
          open && options[active] ? id + "-" + active : undefined
        }
        className={field + " mt-1 pr-8"}
        disabled={!code}
        required
        autoComplete="off"
        placeholder="Search city"
        value={text}
        onFocus={(e) => {
          e.target.select();
          show();
        }}
        onClick={(e) => {
          if (!open) {
            e.currentTarget.select();
            show();
          }
        }}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          setText(e.target.value);
          onChange();
          show();
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Escape" && open) {
            e.preventDefault();
            e.stopPropagation();
            setOpen(false);
          }
          if (e.key === "Enter" && open) {
            e.preventDefault();
            if (options[active]) choose(options[active]);
          }
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (!open) show();
            else if (options.length)
              move(
                (active + (e.key === "ArrowDown" ? 1 : -1) + options.length) %
                  options.length,
              );
          }
        }}
      />
      <ChevronDown
        size={16}
        className="pointer-events-none absolute right-3 top-10 text-muted"
      />
      {open && (
        <div className="absolute z-10 mt-1 max-h-48 w-full overflow-auto rounded-xl border border-line bg-surface p-1 shadow-card">
          {message && (
            <p role="status" className="p-2 text-muted">
              {message}
            </p>
          )}
          <ul id={id + "-list"} role="listbox" aria-label="Cities">
            {options.map((item, i) => (
              <li
                role="option"
                key={item.cityId}
                id={id + "-" + i}
                aria-selected={active === i}
                className="cursor-pointer rounded-lg p-2 hover:bg-canvas aria-selected:bg-mint"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(item)}
              >
                {item.city}
                <span className="block text-xs font-normal text-muted">
                  {item.countryCode}
                  {item.region && "-" + item.region} · {item.timeZone} ·{" "}
                  {item.latitude.toFixed(2)}, {item.longitude.toFixed(2)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function Destinations({
  stops,
  onChange,
}: {
  stops: Stop[];
  onChange: (stops: Stop[]) => void;
}) {
  const next = useRef(1);
  const [countries, setCountries] = useState<Country[]>([]);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/places", { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then(setCountries)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [attempt]);
  return (
    <div className="grid gap-3">
      {failed && (
        <Button
          variant="secondary"
          onClick={() => {
            setFailed(false);
            retry(attempt + 1);
          }}
        >
          Retry loading countries
        </Button>
      )}
      {stops.map((stop, index) => {
        const update = (value: Stop) =>
          onChange(stops.map((s) => (s.id === stop.id ? value : s)));
        return (
          <fieldset
            key={stop.id}
            className="grid min-w-0 gap-3 rounded-2xl border border-line p-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-accent">Destination {index + 1}</span>
              <div className="flex gap-1">
                {index > 0 && (
                  <Button
                    variant="icon"
                    aria-label={`Move destination ${index + 1} up`}
                    onClick={() => {
                      const reordered = [...stops];
                      reordered.splice(index, 1);
                      reordered.splice(index - 1, 0, stop);
                      onChange(reordered);
                    }}
                  >
                    <ArrowUp size={16} />
                  </Button>
                )}
                {stops.length > 1 && (
                  <Button
                    variant="icon"
                    aria-label={`Remove destination ${index + 1}`}
                    onClick={() =>
                      onChange(stops.filter((s) => s.id !== stop.id))
                    }
                  >
                    <Trash2 size={16} />
                  </Button>
                )}
              </div>
            </div>
            <label className="min-w-0">
              Country / region
              <select
                className={field + " mt-1"}
                value={stop.code}
                required
                onChange={(e) =>
                  update({ id: stop.id, code: e.target.value, zone: "" })
                }
              >
                <option value="" disabled>
                  {countries.length ? "Select country" : "Loading…"}
                </option>
                {countries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <CityDropdown
              key={stop.code}
              code={stop.code}
              city={stop.city}
              onChange={(city) =>
                update({ ...stop, city, zone: city?.timeZone ?? "" })
              }
            />
            <label className="min-w-0">
              Time zone
              <select
                className={field + " mt-1"}
                required
                disabled={!stop.city}
                value={stop.zone}
                onChange={(e) => update({ ...stop, zone: e.target.value })}
              >
                <option disabled value="">
                  Select city first
                </option>
                {stop.city &&
                  [...new Set([stop.city.timeZone, ...zones])].map((zone) => (
                    <option key={zone} value={zone}>
                      {zone}
                      {zone === stop.city?.timeZone ? " (local)" : ""}
                    </option>
                  ))}
              </select>
            </label>
          </fieldset>
        );
      })}
      <Button
        variant="secondary"
        onClick={() =>
          onChange([
            ...stops,
            {
              ...firstStop,
              id: next.current++,
              code: stops.at(-1)?.code ?? "",
            },
          ])
        }
      >
        <Plus size={16} />
        Add destination
      </Button>
      <a
        className="text-xs font-normal text-muted underline"
        href="https://www.geonames.org/"
        target="_blank"
        rel="noreferrer"
      >
        City data © GeoNames · CC BY 4.0
      </a>
    </div>
  );
}
