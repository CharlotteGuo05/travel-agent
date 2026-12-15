"use client";
import { useEffect, useId, useState } from "react";

import type { Destination } from "./places";

export function CityDropdown({
  city,
  legacy,
  onChange,
}: {
  city?: Destination;
  legacy?: string;
  onChange: (city: Destination) => void;
}) {
  const id = useId();
  const [text, setText] = useState(city?.city ?? legacy ?? "");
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
    document.getElementById(id)?.blur();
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
      <label className="sr-only" htmlFor={id}>
        City
      </label>
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={id + "-list"}
        aria-autocomplete="list"
        aria-activedescendant={
          open && options[active] ? id + "-" + active : undefined
        }
        className="min-h-11 w-full truncate rounded-lg bg-transparent focus:bg-white text-[28px] leading-[34px] tracking-tight font-semibold placeholder:text-muted focus:ring-2 focus:ring-accent"
        required
        autoComplete="off"
        placeholder="City"
        value={open ? text : city ? city.city : (legacy ?? "")}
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
        onBlur={() => {
          setText(city?.city ?? legacy ?? "");
          setOpen(false);
        }}
        onChange={(e) => {
          setText(e.target.value);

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
      {open && (
        <div className="glass absolute z-30 mt-1 text-sm max-h-48 w-full overflow-auto rounded-xl border border-line bg-surface p-1 shadow-card">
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
                className="min-h-11 cursor-pointer rounded-lg p-2 hover:bg-canvas aria-selected:bg-mint"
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
