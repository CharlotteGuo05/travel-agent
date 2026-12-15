import { useState, useRef, useEffect } from "react";
import { CalendarDays } from "lucide-react";
import { validDate } from "./model";
const ms = 86400000;
const fmt = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  timeZone: "UTC",
});
const month = new Intl.DateTimeFormat("en-US", {
  month: "short",
  timeZone: "UTC",
});
export function TrackDays({
  label,
  value,
  first,
  last,
  onChange,
  error,
}: {
  label: string;
  value: string;
  first: string;
  last: string;
  onChange: (day: string) => void;
  error?: string;
}) {
  const [calendar, open] = useState(false);
  const selected = useRef<HTMLButtonElement>(null);
  const count = 1 + (Date.parse(last) - Date.parse(first)) / ms;
  const index = validDate(value)
    ? (Date.parse(value) - Date.parse(first)) / ms
    : 0;
  const start = Math.max(0, Math.min(index - 45, count - 90));
  useEffect(() => {
    const item = selected.current;
    if (item && item.parentElement) {
      const row = item.parentElement;
      row.scrollLeft =
        item.offsetLeft - (row.clientWidth - item.clientWidth) / 2;
    }
  }, [value]);
  return (
    <div className="min-w-0" role="group" aria-label={label}>
      <p className="mb-2 text-sm font-medium">{label}</p>
      <div className="relative flex gap-2 overflow-x-auto pb-1">
        {Array.from({ length: Math.min(count, 90) }, (_, i) => {
          const d = new Date(Date.parse(first) + (i + start) * ms);
          const key = d.toISOString().slice(0, 10);
          return (
            <button
              key={key}
              type="button"
              ref={key === value ? selected : null}
              aria-label={key}
              aria-pressed={key === value}
              onClick={() => {
                onChange(key);
                open(false);
              }}
              className="grid size-14 shrink-0 place-content-center rounded-xl bg-canvas text-sm font-semibold aria-pressed:bg-[#202324] aria-pressed:text-white"
            >
              <span className="text-[10px] font-normal uppercase">
                {fmt.format(d)}
              </span>
              {month.format(d)} {d.getUTCDate()}
            </button>
          );
        })}
        <button
          type="button"
          className="flex w-28 shrink-0 items-center gap-1 rounded-xl border border-line px-2 text-xs font-medium"
          aria-expanded={calendar}
          onClick={() => open(!calendar)}
        >
          <CalendarDays className="shrink-0" size={16} />
          Select another day
        </button>
      </div>
      {calendar && (
        <input
          className="mt-2 block min-h-11 w-full rounded-xl border border-line px-3"
          aria-label={label + " calendar"}
          type="date"
          min={first}
          max={last}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {error && (
        <p role="alert" className="text-xs text-red-800">
          {error}
        </p>
      )}
    </div>
  );
}
