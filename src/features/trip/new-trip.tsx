"use client";
import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Plus } from "lucide-react";
import { BottomSheet } from "../../components/ui/sheet";
import { Button } from "../../components/ui/primitives";
import { validateTrip } from "./model";

const field =
  "mt-1 block w-full min-w-0 rounded-xl border border-line bg-surface p-3 text-base font-normal";
const zones = ["UTC", ...Intl.supportedValuesOf("timeZone")];

export function NewTrip({ initiallyOpen }: { initiallyOpen: boolean }) {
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
    setOpen(next);
    if (initiallyOpen) window.history.replaceState(null, "", "/trips");
  }
  return (
    <BottomSheet
      title="New Trip"
      description="Choose the dates and local time zone of your destination."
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
          const input = {
            city: value("city"),
            country: value("country"),
            startDate: value("startDate"),
            endDate: value("endDate"),
            timeZone: value("timeZone"),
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
        <label>
          City
          <input
            name="city"
            required
            maxLength={100}
            className={field}
            autoComplete="off"
          />
        </label>
        <label>
          Country
          <input
            name="country"
            required
            maxLength={100}
            className={field}
            autoComplete="off"
          />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="min-w-0">
            Start date
            <input
              className={field + " px-1"}
              type="date"
              required
              name="startDate"
            />
          </label>
          <label className="min-w-0">
            End date
            <input
              className={field + " px-1"}
              type="date"
              required
              name="endDate"
            />
          </label>
        </div>
        <label>
          Destination time zone
          <input
            className={field}
            required
            name="timeZone"
            autoComplete="off"
            list="time-zones"
            placeholder="Search by region or city"
            onFocus={(e) => e.target.select()}
            defaultValue={Intl.DateTimeFormat().resolvedOptions().timeZone}
          />
        </label>
        <datalist id="time-zones">
          {zones.map((zone) => (
            <option key={zone} value={zone} />
          ))}
        </datalist>
        <fieldset>
          <legend>
            Cover <span className="font-normal text-muted">(optional)</span>
          </legend>
          <div className="mt-2 flex items-center gap-3">
            <input
              className="h-12 w-20 rounded-xl border border-line text-center text-lg"
              name="emoji"
              aria-label="Cover emoji"
              placeholder="Emoji"
              value={emoji}
              onChange={(e) => {
                setEmoji(e.target.value.trim());
                if (file.current) file.current.value = "";
                setPhoto("");
              }}
            />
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
                  if (name) setEmoji("");
                }}
              />
            </label>
          </div>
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
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : "Create Trip"}
        </Button>
      </form>
    </BottomSheet>
  );
}
