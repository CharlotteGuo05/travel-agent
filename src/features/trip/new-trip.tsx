"use client";
import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Plus, ChevronDown } from "lucide-react";
import { BottomSheet } from "../../components/ui/sheet";
import { Button } from "../../components/ui/primitives";
import { localDay, validateTrip } from "./model";

import { Destinations, firstStop } from "./destinations";
import { isSingleEmoji } from "../me/profile";
import { EmojiPicker } from "../../components/ui/emoji-picker";
const field =
  "mt-1 block w-full min-w-0 rounded-xl border border-line bg-surface p-3 text-base font-normal";

export function NewTrip({ initiallyOpen }: { initiallyOpen: boolean }) {
  const [stops, setStops] = useState([firstStop]);
  const [pick, setPick] = useState(false);
  const [open, setOpen] = useState(initiallyOpen);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [emoji, setEmoji] = useState("");
  const [photo, setPhoto] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const router = useRouter();
  function change(next: boolean) {
    if (busy) return;
    setError("");
    setPhoto("");
    setEmoji("");
    setStops([firstStop]);
    setPick(false);
    setOpen(next);
    if (initiallyOpen) window.history.replaceState(null, "", "/trips");
  }
  return (
    <BottomSheet
      title="New Trip"
      description="Search for cities in travel order."
      open={open}
      onOpenChange={change}
      trigger={
        <Button>
          <Plus size={17} />
          New Trip
        </Button>
      }
    >
      <form
        className="grid gap-4 text-sm font-semibold"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const data = new FormData(e.currentTarget);
          const value = (name: string) => String(data.get(name) ?? "").trim();
          if (stops.some((stop) => !stop.city)) {
            setError("Pick a city from the dropdown for every destination.");
            return;
          }
          data.set(
            "destinations",
            JSON.stringify(
              stops.map((stop) => ({
                cityId: stop.city?.cityId,
                countryCode: stop.city?.countryCode,
                timeZone: stop.city?.timeZone,
              })),
            ),
          );
          data.set("emoji", emoji);
          const input = {
            city: stops[0].city!.city,
            country: stops[0].city!.country,
            timeZone: stops[0].city!.timeZone,
            startDate: value("startDate"),
            endDate: value("endDate"),
            emoji: value("emoji"),
          };
          const problem = validateTrip(input);
          if (problem) {
            setError(problem);
            return;
          }
          if ((file.current?.files?.[0]?.size ?? 0) >= 4000000) {
            setError("Choose a photo under 4 MB.");
            return;
          }
          setBusy(true);
          setError("");
          try {
            const response = await fetch("/api/trips", {
              method: "POST",
              body: data,
            });
            const body = await response.json();
            if (!response.ok) {
              setError(body.error);
              setBusy(false);
              return;
            }
            if (initiallyOpen) window.history.replaceState(null, "", "/trips");
            setOpen(false);
            router.push("/trips/" + body.id + "?date=" + input.startDate);
          } catch {
            setBusy(false);
            setError("Couldn’t save. Check your connection and try again.");
          }
        }}
      >
        <Destinations stops={stops} onChange={setStops} />
        <TripDates />
        <fieldset>
          <legend>
            Cover <span className="font-normal text-muted">(optional)</span>
          </legend>
          <div className="mt-2 flex items-center gap-3">
            <button
              type="button"
              aria-label="Cover emoji"
              aria-expanded={pick}
              className="flex h-12 items-center gap-2 rounded-xl border border-line px-3"
              onClick={() => setPick(!pick)}
            >
              {emoji && emoji.length <= 64 && isSingleEmoji(emoji)
                ? emoji
                : "Emoji"}{" "}
              <ChevronDown size={15} />
            </button>
            <span className="text-muted">or</span>
            <label className="flex min-h-12 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-xl border border-line px-3 focus-within:ring-2 focus-within:ring-accent">
              <ImagePlus size={18} className="shrink-0" />
              <span className="truncate">{photo || "Choose photo"}</span>
              <input
                ref={file}
                type="file"
                className="sr-only"
                name="image"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const name = e.target.files?.[0]?.name ?? "";
                  setPhoto(name);
                  if (name) {
                    setEmoji("");
                    setPick(false);
                  }
                }}
              />
            </label>
          </div>
          {pick && (
            <EmojiPicker
              value={emoji}
              onChange={(value) => {
                setEmoji(value);
                if (file.current) file.current.value = "";
                setPhoto("");
              }}
            />
          )}
          {emoji && (
            <button
              type="button"
              className="min-h-11 text-accent"
              onClick={() => setEmoji("")}
            >
              Remove emoji
            </button>
          )}
          {photo && (
            <button
              type="button"
              className="min-h-11 text-accent"
              onClick={() => {
                if (file.current) file.current.value = "";
                setPhoto("");
              }}
            >
              Remove photo
            </button>
          )}
        </fieldset>
        {error && (
          <p role="alert" className="text-red-800">
            {error}
          </p>
        )}
        <Button
          type="submit"
          disabled={busy || (!!emoji && !isSingleEmoji(emoji))}
        >
          {busy ? "Saving…" : "Create Trip"}
        </Button>
      </form>
    </BottomSheet>
  );
}

function TripDates() {
  const [today] = useState(() =>
    localDay(Intl.DateTimeFormat().resolvedOptions().timeZone, new Date()),
  );
  return (
    <div className="grid grid-cols-2 gap-2">
      <label className="min-w-0">
        Start date
        <input
          className={field + " px-1"}
          type="date"
          defaultValue={today}
          required
          name="startDate"
        />
      </label>
      <label className="min-w-0">
        End date
        <input
          className={field + " px-1"}
          type="date"
          defaultValue={today}
          required
          name="endDate"
        />
      </label>
    </div>
  );
}
