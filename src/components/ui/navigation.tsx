"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BriefcaseBusiness, UserRound } from "lucide-react";
import { GlassSurface } from "./glass-surface";

const destinations = { Trip: BriefcaseBusiness, Me: UserRound };
type Tab = keyof typeof destinations;
export function BottomNavigation() {
  const active = usePathname() === "/me" ? "Me" : "Trip";
  return (
    <nav
      aria-label="Main"
      className="floating-nav fixed inset-x-4 z-10 mx-auto max-w-sm rounded-full"
    >
      <GlassSurface radius={48} />
      <div className="relative flex gap-1 p-1.5">
        {(Object.keys(destinations) as Tab[]).map((name) => {
          const Icon = destinations[name];
          return (
            <Link
              key={name}
              href={name === "Trip" ? "/trips" : "/me"}
              aria-current={active === name ? "page" : undefined}
              className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full text-sm font-semibold text-muted aria-[current=page]:bg-black/5 aria-[current=page]:text-[#145cc5] motion-safe:transition-colors hover:bg-black/5"
            >
              <Icon size={20} aria-hidden="true" />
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
          className="day-tile relative flex min-w-14 flex-col items-center rounded-2xl px-4 py-2"
        >
          {day === value && <GlassSurface radius={16} />}
          <span className="relative text-xs uppercase tracking-wide">
            {label}
          </span>
          <span className="relative text-lg font-semibold">{day}</span>
        </button>
      ))}
    </div>
  );
}
