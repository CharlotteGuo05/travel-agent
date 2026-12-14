"use client";
import { useState } from "react";
import {
  CalendarDays,
  Users,
  Plus,
  Landmark,
  Utensils,
  MapPin,
  Building2,
  BriefcaseBusiness,
  UserRound,
  PlaneTakeoff,
} from "lucide-react";
import { Button, Card, Pill, StatusPill } from "../../components/ui/primitives";
import { BottomNavigation, DateSelector } from "../../components/ui/navigation";
import { BottomSheet } from "../../components/ui/sheet";
import { Skyline } from "./skyline";

const days = [
  { label: "Thu", day: "14" },
  { label: "Fri", day: "15" },
  { label: "Sat", day: "16" },
];
const icons = {
  Stay: Building2,
  Culture: Landmark,
  Dining: Utensils,
  Activity: MapPin,
};
type Sample = {
  day: string;
  time: string;
  name: string;
  kind: keyof typeof icons;
  status: "Booked" | "Pending";
  place?: string;
};
const samples: Sample[] = [
  {
    day: "14",
    time: "10:00",
    kind: "Culture",
    name: "The Art Institute of Chicago",
    place: "Michigan Avenue",
    status: "Booked",
  },
  {
    day: "14",
    time: "13:30",
    kind: "Dining",
    name: "Lunch by the river",
    place: "River North",
    status: "Pending",
  },
  {
    day: "14",
    time: "16:00",
    kind: "Stay",
    name: "Lakefront Hotel",
    place: "Streeterville",
    status: "Booked",
  },
  {
    day: "15",
    time: "09:00",
    kind: "Activity",
    name: "Chicago Architecture Center River Cruise along the Chicago River",
    place: "Riverwalk",
    status: "Booked",
  },
];

function AddTrack({ onAdd }: { onAdd: (name: string, time: string) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  return (
    <BottomSheet
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        setName("");
      }}
      trigger={
        <Button>
          <Plus size={17} />
          Add to trip
        </Button>
      }
      title="Add Trip Track"
      description="Preview only. Refreshing clears your changes."
    >
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const time = new FormData(event.currentTarget).get("time");
          if (!name.trim() || typeof time !== "string" || !time) return;
          onAdd(name.trim(), time);
          setOpen(false);
        }}
      >
        <label className="grid gap-2 font-medium">
          Name
          <input
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={160}
            placeholder="Museum, restaurant, or stop"
            className="min-w-0 w-full rounded-xl border border-line p-3 font-normal"
          />
        </label>
        <label className="grid gap-2 font-medium">
          Time
          <input
            type="time"
            name="time"
            required
            defaultValue="12:00"
            className="w-full min-w-0 rounded-xl border border-line p-3"
          />
        </label>
        <Button type="submit" disabled={!name.trim()}>
          Add Trip Track
        </Button>
      </form>
    </BottomSheet>
  );
}
function TrackCard({ track }: { track: Sample }) {
  const Icon = icons[track.kind];
  return (
    <li className="relative grid grid-cols-[3.8rem_minmax(0,1fr)] gap-3 pb-4 before:absolute before:left-[3.5rem] before:top-7 before:bottom-[-1.75rem] before:w-px before:bg-line last:before:hidden">
      <time className="relative pt-5 text-label font-medium tabular-nums after:absolute after:left-[3.25rem] after:top-6 after:size-[9px] after:rounded-full after:bg-accent">
        {track.time}
      </time>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-1">
          <span className="inline-flex items-center gap-1.5 text-label text-muted">
            <Icon size={16} />
            {track.kind}
          </span>
          <StatusPill status={track.status} />
        </div>
        <h3 className="mt-2 font-semibold wrap-anywhere">{track.name}</h3>
        {track.place && (
          <p className="mt-1 flex items-center gap-1 text-label text-muted">
            <MapPin size={13} />
            {track.place}
          </p>
        )}
      </Card>
    </li>
  );
}
export function Demo() {
  const [tab, setTab] = useState<"Trip" | "Me">("Trip");
  const [day, setDay] = useState("14");
  const [tracks, setTracks] = useState(() =>
    samples.map((track, id) => ({ ...track, id })),
  );
  const today = tracks
    .filter((t) => t.day === day)
    .sort((a, b) => a.time.localeCompare(b.time));
  return (
    <>
      <header className="mx-auto flex max-w-5xl items-center justify-between px-gutter py-5">
        <span className="inline-flex items-center gap-2 font-bold tracking-tight">
          <PlaneTakeoff className="text-accent" />
          Travel Agent
        </span>
        <Pill tone="neutral">Design preview</Pill>
      </header>
      <main className="mx-auto max-w-5xl px-gutter pb-[calc(6rem+env(safe-area-inset-bottom))]">
        {tab === "Trip" ? (
          <div className="grid items-start gap-7 md:grid-cols-[.9fr_1.1fr] md:gap-10 md:pt-5">
            <Card className="overflow-hidden p-0">
              <Skyline />
              <div className="p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h1 className="text-2xl font-bold tracking-tight">Chicago</h1>
                  <Pill>2 nights</Pill>
                </div>
                <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-label text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays size={15} />
                    May 14–16, 2026
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Users size={15} />2 travelers
                  </span>
                </p>
              </div>
            </Card>
            <section className="min-w-0" aria-labelledby="itinerary">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 id="itinerary" className="text-xl font-bold tracking-tight">
                  Your itinerary
                </h2>
                <AddTrack
                  onAdd={(name, time) =>
                    setTracks((prev) => [
                      ...prev,
                      {
                        id: prev.length,
                        day,
                        name,
                        time,
                        kind: "Activity",
                        status: "Pending",
                      },
                    ])
                  }
                />
              </div>
              <DateSelector days={days} value={day} onChange={setDay} />
              <div aria-live="polite" className="mt-5">
                {today.length ? (
                  <ol>
                    {today.map((track) => (
                      <TrackCard key={track.id} track={track} />
                    ))}
                  </ol>
                ) : (
                  <Card className="grid justify-items-center gap-2 py-8">
                    <BriefcaseBusiness />
                    <h3 className="font-semibold">No plans yet</h3>
                    <p className="text-sm text-muted">
                      Add a stop for May {day}.
                    </p>
                  </Card>
                )}
              </div>
            </section>
          </div>
        ) : (
          <Card className="mx-auto max-w-sm text-center">
            <UserRound className="mx-auto" />
            <h1 className="my-2 text-xl font-bold">Me</h1>
            <p className="text-sm text-muted">Sample traveler · Preview only</p>
            <Button
              className="mt-5"
              variant="secondary"
              onClick={() => setTab("Trip")}
            >
              Back to Chicago
            </Button>
          </Card>
        )}
      </main>
      <BottomNavigation active={tab} onSelect={setTab} />
    </>
  );
}
