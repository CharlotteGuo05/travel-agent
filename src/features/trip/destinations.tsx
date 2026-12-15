"use client";
import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Plus, Trash2, ArrowUp } from "lucide-react";
import { Button } from "../../components/ui/primitives";
import type { Destination } from "./places";

const field =
  "block w-full min-w-0 truncate rounded-xl border border-line bg-surface p-3 text-base font-normal disabled:bg-canvas";
type Stop = { id: number; city?: Destination };
export const firstStop: Stop = { id: 0 };

function CityDropdown({
  city,
  onChange,
}: {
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
    if (!open) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          "/api/places?" + new URLSearchParams({ q: query }),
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
  }, [query, open]);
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
                  {item.country}
                  {item.region && " · " + item.region}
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
  const next = useRef(stops.length);
  return (
    <div className="grid gap-3">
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
            <CityDropdown
              city={stop.city}
              onChange={(city) => update({ ...stop, city })}
            />
          </fieldset>
        );
      })}
      <Button
        variant="secondary"
        onClick={() => onChange([...stops, { id: next.current++ }])}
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
