"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BriefcaseBusiness, UserRound } from "lucide-react";
import { clsx } from "clsx";

const destinations = { Trip: BriefcaseBusiness, Me: UserRound };
type Tab = keyof typeof destinations;
export function BottomNavigation() {
  const active = usePathname() === "/me" ? "Me" : "Trip";
  return (
    <nav
      aria-label="Main"
      className="safe-bottom fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface"
    >
      <div className="mx-auto flex max-w-sm justify-around py-2">
        {(Object.keys(destinations) as Tab[]).map((name) => {
          const Icon = destinations[name];
          return (
            <Link
              key={name}
              href={name === "Trip" ? "/trips" : "/me"}
              aria-current={active === name ? "page" : undefined}
              className="flex min-h-12 min-w-24 flex-col items-center gap-1 text-xs font-semibold text-muted aria-current:text-accent"
            >
              <span
                className="rounded-full px-5 py-1"
                style={
                  active === name
                    ? { backgroundColor: "var(--color-mint)" }
                    : undefined
                }
              >
                <Icon size={20} />
              </span>
              {name}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
export function DateSelector({
  days,
  value,
  onChange,
}: {
  days: readonly { label: string; day: string }[];
  value: string;
  onChange: (day: string) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Trip dates"
      className="flex gap-2 overflow-x-auto p-1 -mx-1"
    >
      {days.map(({ day, label }) => (
        <button
          key={day}
          aria-pressed={day === value}
          onClick={() => onChange(day)}
          className={clsx(
            "flex min-w-14 flex-col items-center rounded-2xl border px-4 py-2",
            day === value
              ? "bg-ink text-white border-ink"
              : "bg-surface border-line hover:bg-mint",
          )}
        >
          <span className="text-xs uppercase tracking-wide">{label}</span>
          <span className="text-lg font-semibold">{day}</span>
        </button>
      ))}
    </div>
  );
}
