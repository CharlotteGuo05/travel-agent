import { DatePicker } from "../../components/ui/pickers";
import { useRef, useEffect } from "react";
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
  first: startDay,
  last: endDay,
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
  const selected = useRef<HTMLButtonElement>(null);
  const first =
    startDay === "1000-01-01"
      ? startDay
      : new Date(Date.parse(startDay) - ms).toISOString().slice(0, 10);
  const last =
    endDay === "9999-12-31"
      ? endDay
      : new Date(Date.parse(endDay) + ms).toISOString().slice(0, 10);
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
  }, [value, first, last]);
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
              }}
              className="day-tile grid size-14 shrink-0 place-content-center text-sm font-semibold"
            >
              <span className="text-[10px] font-normal uppercase">
                {fmt.format(d)}
              </span>
              {month.format(d)} {d.getUTCDate()}
            </button>
          );
        })}
        <DatePicker label={label} value={value || startDay} onChange={onChange}>
          <button
            type="button"
            className="glass-pill flex w-28 shrink-0 items-center gap-1 rounded-xl border border-line px-2 text-xs font-medium"
          >
            <CalendarDays className="shrink-0" size={16} />
            Select another day
          </button>
        </DatePicker>
      </div>
      {error && (
        <p role="alert" className="text-xs text-red-800">
          {error}
        </p>
      )}
    </div>
  );
}
