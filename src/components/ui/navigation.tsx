"use client";
import { GlassSurface } from "./glass-surface";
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
      className="floating-nav fixed inset-x-4 z-10 mx-auto max-w-sm rounded-full"
    >
      <GlassSurface radius={40} />
      <div className="nav-links relative flex justify-around py-2">
        {(Object.keys(destinations) as Tab[]).map((name) => {
          const Icon = destinations[name];
          return (
            <Link
              key={name}
              href={name === "Trip" ? "/trips" : "/me"}
              aria-current={active === name ? "page" : undefined}
              className="flex min-h-12 min-w-16 flex-col items-center gap-1 text-xs font-semibold text-muted aria-[current=page]:text-accent"
            >
              <span className="rounded-full px-3 py-1">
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
              ? "day-tile text-accent border-transparent"
              : "day-tile border-transparent",
          )}
        >
          <span className="text-xs uppercase tracking-wide">{label}</span>
          <span className="text-lg font-semibold">{day}</span>
        </button>
      ))}
    </div>
  );
}
