"use client";
import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, ChevronDown } from "lucide-react";
import { Hero } from "./hero";
import { Button } from "../../components/ui/primitives";
import { localDay, validateTrip, type Trip } from "./model";

import { Destinations, firstStop } from "./destinations";
import { isSingleEmoji } from "../me/profile";
import { EmojiPicker } from "../../components/ui/emoji-picker";
const field =
  "mt-1 block w-full min-w-0 rounded-xl border border-line bg-surface p-3 text-base font-normal";

export function TripEditor({
  trip,
  onCancel,
  range,
}: {
  trip?: Trip;
  onCancel?: () => void;
  range?: string;
}) {
  const [stops, setStops] = useState(() =>
    trip?.destinations?.length
      ? trip.destinations.map((city, id) => ({ city, id }))
      : [firstStop],
  );
  const [pick, setPick] = useState(false);
  const [keep, setKeep] = useState(!!trip?.hasImage);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [emoji, setEmoji] = useState(trip?.emoji ?? "");
  const [photo, setPhoto] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const router = useRouter();
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  const names = stops
    .map((s) => s.city?.city)
    .filter(Boolean)
    .join(" → ");
  return (
    <form
      aria-label="Trip header"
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
        if (keep) data.set("keepImage", "1");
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
          const response = await fetch(
            trip ? "/api/trips/" + trip.id : "/api/trips",
            {
              method: trip ? "PATCH" : "POST",
              body: data,
            },
          );
          const body = await response.json();
          if (!response.ok) {
            setError(body.error);
            setBusy(false);
            return;
          }
          if (trip) {
            window.location.reload();
            return;
          }
          const params = new URLSearchParams({ date: input.startDate });
          if (range && range !== "all") params.set("range", range);
          router.replace("/trips/" + body.id + "?" + params);
        } catch {
          setBusy(false);
          setError("Couldn’t save. Check your connection and try again.");
        }
      }}
    >
      <Hero
        image={preview || (keep ? "/api/trips/" + trip?.id + "/cover" : "")}
        emoji={isSingleEmoji(emoji) ? emoji : ""}
      />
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
                if (!name) return;
                setKeep(false);
                setPreview(URL.createObjectURL(e.target.files![0]));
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
              setKeep(false);
              setPreview("");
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
        {(photo || keep) && (
          <button
            type="button"
            className="min-h-11 text-accent"
            onClick={() => {
              if (file.current) file.current.value = "";
              setKeep(false);
              setPreview("");
              setPhoto("");
            }}
          >
            Remove photo
          </button>
        )}
      </fieldset>
      <h1 className="text-3xl font-bold tracking-tight wrap-anywhere">
        {names || "New Trip"}
      </h1>
      <Destinations stops={stops} onChange={setStops} />
      <TripDates trip={trip} />
      {trip && (
        <p className="font-normal text-muted">{trip.travelers.join(", ")}</p>
      )}
      {error && (
        <p role="alert" className="text-red-800">
          {error}
        </p>
      )}
      <Button
        type="submit"
        disabled={busy || (!!emoji && !isSingleEmoji(emoji))}
      >
        {busy ? "Saving…" : "Done"}
      </Button>
      {onCancel && (
        <Button variant="secondary" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
      )}
    </form>
  );
}

function TripDates({ trip }: { trip?: Trip }) {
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
          defaultValue={trip?.startDate ?? today}
          required
          name="startDate"
        />
      </label>
      <label className="min-w-0">
        End date
        <input
          className={field + " px-1"}
          type="date"
          defaultValue={trip?.endDate ?? today}
          required
          name="endDate"
        />
      </label>
    </div>
  );
}
