"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, Clock3, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button } from "./primitives";

type Field = {
  label: string;
  value: string;
  onChange: (value: string) => void;
};

function Picker({
  label,
  trigger,
  children,
}: {
  label: string;
  trigger: ReactNode;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-ink/20" />
        <Dialog.Content
          aria-describedby={undefined}
          className="glass glass-sheet pop-in fixed top-1/2 left-1/2 z-[61] max-h-[90dvh] w-[min(24rem,calc(100%-1.5rem))] -translate-1/2 overflow-y-auto rounded-3xl p-4"
        >
          <div className="mb-3 flex items-center justify-between pl-2">
            <Dialog.Title className="text-xl font-medium">{label}</Dialog.Title>
            <Dialog.Close asChild>
              <Button variant="icon" aria-label="Close picker">
                <X size={18} />
              </Button>
            </Dialog.Close>
          </div>
          {children(() => setOpen(false))}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");
const months = Array.from({ length: 12 }, (_, m) =>
  new Date(2000, m, 1).toLocaleString("en-US", { month: "long" }),
);
type CalendarProps = Field & { min?: string; max?: string };
function Calendar({
  value,
  min = "1000-01-01",
  max = "9999-12-31",
  onChange,
}: CalendarProps) {
  const initial = value && value >= min && value <= max ? value : min;
  const [page, setPage] = useState(initial.slice(0, 7));
  const [year, month] = page.split("-").map(Number);
  const [jump, setJump] = useState(false);
  const [draft, setDraft] = useState(String(year));
  const first = new Date(Date.UTC(year, month - 1, 1));
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
  function step(delta: number) {
    setPage(
      new Date(Date.UTC(year, month - 1 + delta, 1)).toISOString().slice(0, 7),
    );
  }
  if (jump)
    return (
      <div className="grid gap-3">
        <div className="flex items-center justify-between">
          <Button
            variant="icon"
            aria-label="Previous year"
            disabled={Number(draft) <= Number(min.slice(0, 4))}
            onClick={() => setDraft(String(Number(draft) - 1))}
          >
            <ChevronLeft size={18} />
          </Button>
          <input
            aria-label="Year"
            inputMode="numeric"
            maxLength={4}
            className="h-11 w-24 rounded-xl border border-line text-center text-lg tabular-nums"
            value={draft}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))}
          />
          <Button
            variant="icon"
            aria-label="Next year"
            disabled={Number(draft) >= Number(max.slice(0, 4))}
            onClick={() => setDraft(String(Number(draft) + 1))}
          >
            <ChevronRight size={18} />
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {months.map((name, i) => {
            const key = draft + "-" + pad(i + 1);
            return (
              <button
                type="button"
                key={name}
                className="glass-pill min-h-11 rounded-2xl disabled:opacity-35"
                aria-label={name}
                aria-pressed={key === page}
                disabled={
                  draft.length !== 4 ||
                  key < min.slice(0, 7) ||
                  key > max.slice(0, 7)
                }
                onClick={() => {
                  setPage(key);
                  setJump(false);
                }}
              >
                {name.slice(0, 3)}
              </button>
            );
          })}
        </div>
      </div>
    );
  return (
    <>
      <div className="mb-3 flex items-center justify-between">
        <Button
          variant="icon"
          aria-label="Previous month"
          disabled={page <= min.slice(0, 7)}
          onClick={() => step(-1)}
        >
          <ChevronLeft size={18} />
        </Button>
        <button
          type="button"
          aria-label="Choose month and year"
          className="min-h-11 rounded-xl px-2 text-lg font-medium"
          onClick={() => {
            setDraft(String(year));
            setJump(true);
          }}
        >
          <span aria-live="polite">
            {months[month - 1]} {year}
          </span>
        </button>
        <Button
          variant="icon"
          aria-label="Next month"
          disabled={page >= max.slice(0, 7)}
          onClick={() => step(1)}
        >
          <ChevronRight size={18} />
        </Button>
      </div>
      <div className="grid grid-cols-7 text-center text-sm tabular-nums">
        {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((day) => (
          <span key={day} className="py-2 text-xs text-muted">
            {day}
          </span>
        ))}
        {Array.from({ length }, (_, i) => {
          const key = page + "-" + pad(i + 1);
          return (
            <button
              type="button"
              key={key}
              style={
                i === 0 ? { gridColumnStart: first.getUTCDay() + 1 } : undefined
              }
              className="picker-choice min-h-11 rounded-2xl enabled:hover:bg-neutral-pill disabled:opacity-30"
              aria-label={key}
              aria-pressed={value === key}
              disabled={key < min || key > max}
              onClick={() => onChange(key)}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
    </>
  );
}

export function DatePicker({
  children,
  ...props
}: CalendarProps & { children: ReactNode }) {
  return (
    <Picker label={props.label} trigger={children}>
      {(close) => (
        <Calendar
          {...props}
          onChange={(day) => {
            props.onChange(day);
            close();
          }}
        />
      )}
    </Picker>
  );
}

function TimeColumn({ label, value, onChange }: Field) {
  const selected = useRef<HTMLButtonElement>(null);
  const count = label === "Hour" ? 24 : 60;
  useEffect(() => {
    const item = selected.current;
    if (item && item.parentElement) {
      const row = item.parentElement;
      row.scrollTop =
        item.offsetTop - (row.clientHeight - item.clientHeight) / 2;
    }
  }, [value]);
  return (
    <div className="min-w-0 flex-1">
      <p className="mb-2 text-center text-xs text-muted">{label}</p>
      <div
        role="group"
        aria-label={label}
        className="relative h-[min(13.75rem,32dvh)] overflow-y-auto overscroll-contain rounded-3xl bg-ink/[.035] p-1 [scrollbar-width:thin]"
      >
        {Array.from({ length: count }, (_, i) => {
          const n = pad(i);
          return (
            <button
              key={n}
              type="button"
              className="picker-choice block h-11 w-full rounded-2xl text-lg tabular-nums hover:bg-neutral-pill"
              tabIndex={n === value ? 0 : -1}
              ref={n === value ? selected : null}
              aria-pressed={n === value}
              onKeyDown={(e) => {
                const delta =
                  e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
                if (!delta) return;
                e.preventDefault();
                const next = (count + i + delta) % count;
                (
                  e.currentTarget.parentElement?.children[
                    next
                  ] as HTMLButtonElement
                )?.focus();
                onChange(pad(next));
              }}
              onClick={() => onChange(n)}
            >
              {n}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function TimePanel({ value, onChange }: Pick<Field, "value" | "onChange">) {
  const [hour, setHour] = useState(value.slice(0, 2) || "12");
  const [minute, setMinute] = useState(value.slice(3, 5) || "00");
  return (
    <>
      <p
        aria-live="polite"
        className="mb-4 text-center text-4xl tracking-tight tabular-nums"
      >
        {hour}:{minute}
      </p>
      <div className="flex gap-3">
        <TimeColumn label="Hour" value={hour} onChange={setHour} />
        <TimeColumn label="Minute" value={minute} onChange={setMinute} />
      </div>
      <div className="mt-5 flex gap-3">
        {value && (
          <Button variant="secondary" onClick={() => onChange("")}>
            Clear
          </Button>
        )}
        <Button
          className="flex-1"
          onClick={() => onChange(hour + ":" + minute)}
        >
          Done
        </Button>
      </div>
    </>
  );
}

export function TimePicker({
  label,
  value,
  onChange,
  error,
}: Field & { error?: string }) {
  const errorId = useId();
  return (
    <div className="text-sm font-medium">
      {label}
      <Picker
        label={label}
        trigger={
          <button
            type="button"
            aria-label={label}
            aria-describedby={error ? errorId : undefined}
            className="mt-1 flex min-h-11 w-full items-center justify-between rounded-xl border border-line px-3 py-2 text-base font-normal tabular-nums"
          >
            {value || <span className="text-muted">Select time</span>}
            <Clock3 size={17} className="text-muted" />
          </button>
        }
      >
        {(close) => (
          <TimePanel
            value={value}
            onChange={(time) => {
              onChange(time);
              close();
            }}
          />
        )}
      </Picker>
      {error && (
        <span id={errorId} role="alert" className="text-xs text-red-800">
          {error}
        </span>
      )}
    </div>
  );
}
