import { useRef, useState } from "react";
import { Ellipsis, Plus, Trash2 } from "lucide-react";
import { Button } from "../../components/ui/primitives";
import { BottomSheet } from "../../components/ui/sheet";
import {
  blankTrack,
  kinds,
  validateTrack,
  type Fields,
  type Problems,
  type Track,
} from "./track";

type Props = {
  tripId: string;
  first: string;
  last: string;
  day: string;
  zone: string;
  track?: Track;
  changed: (day: string, tracks: Track[]) => void;
};
const zones = Intl.supportedValuesOf("timeZone");

export function TrackEditor(props: Props) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  return (
    <BottomSheet
      open={open}
      onOpenChange={(next) => {
        if (!saving) setOpen(next);
      }}
      title={props.track ? "Edit Trip Track" : "Add to Trip"}
      description={
        props.track
          ? "Update this plan or remove it from your itinerary."
          : "Choose a type and enter the details."
      }
      trigger={
        props.track ? (
          <button
            aria-label={"Edit " + props.track.title}
            className="-my-2 -mr-2 grid size-10 place-items-center rounded-full hover:bg-canvas"
          >
            <Ellipsis size={17} />
          </button>
        ) : (
          <Button className="ml-auto bg-[#202324]">
            <Plus size={16} />
            Add to Trip
          </Button>
        )
      }
    >
      {open && (
        <Editor
          {...props}
          saving={saving}
          setSaving={setSaving}
          close={() => setOpen(false)}
        />
      )}
    </BottomSheet>
  );
}

function Editor({
  tripId,
  first,
  last,
  day,
  zone,
  track,
  changed,
  saving,
  setSaving,
  close,
}: Props & {
  saving: boolean;
  setSaving: (v: boolean) => void;
  close: () => void;
}) {
  const [draft, setDraft] = useState<Fields>(() => ({
    ...blankTrack,
    date: day,
    timeZone: zone,
    endTimeZone: zone,
    ...track,
  }));
  const [base, setBase] = useState(track);
  const [latest, setLatest] = useState<Track>();
  const [errors, setErrors] = useState<Problems>({});
  const [message, setMessage] = useState("");
  const requestId = useRef("");
  const lock = useRef(false);
  const flight = draft.kind === "flight",
    hotel = draft.kind === "hotel";
  const input =
    "mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-line bg-surface px-3 py-2 text-base font-normal";
  function set(key: keyof Fields, value: string) {
    const next = { ...draft, [key]: value };
    if (key === "kind") {
      next.endTimeZone =
        value === "flight" ? next.endTimeZone || next.timeZone : "";
      if (value !== "hotel" && value !== "flight") next.endDate = "";
    }
    setDraft(next);
    setErrors({});
    setMessage("");
  }
  function field(
    key: keyof Fields,
    label: string,
    type = "text",
    options?: string[],
  ) {
    const props = {
      className: input,
      value: draft[key],
      name: key,
      "aria-label": label,
      "aria-invalid": !!errors[key],
      onChange: (
        e: React.ChangeEvent<
          HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
        >,
      ) => set(key, e.target.value),
    };
    return (
      <label className="block min-w-0 text-sm font-medium">
        {label}
        {options ? (
          <select {...props}>
            {options.map((v) => (
              <option
                key={v}
                value={key === "kind" || key === "status" ? v.toLowerCase() : v}
              >
                {v}
              </option>
            ))}
          </select>
        ) : type === "textarea" ? (
          <textarea {...props} rows={2} />
        ) : (
          <input
            {...props}
            type={type}
            min={type === "date" ? first : undefined}
            max={type === "date" ? last : undefined}
          />
        )}
        {errors[key] && (
          <span role="alert" className="text-xs text-red-800">
            {errors[key]}
          </span>
        )}
      </label>
    );
  }
  async function submit(remove = false) {
    if (lock.current) return;
    if (!remove) {
      const issues = validateTrack(draft, first, last);
      setErrors(issues);
      if (Object.keys(issues).length) {
        document.getElementsByName(Object.keys(issues)[0])[0]?.focus();
        return;
      }
    }
    lock.current = true;
    setSaving(true);
    setMessage("");
    try {
      if (!requestId.current) requestId.current = crypto.randomUUID();
      const res = await fetch(
        "/api/trips/" + tripId + "/tracks" + (base ? "/" + base.id : ""),
        {
          method: remove ? "DELETE" : base ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...draft,
            id: base?.id ?? requestId.current,
            version: base?.version,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setErrors(data.fields ?? {});
        setLatest(data.latest);
        setMessage(data.error || "Could not save. Try again.");
        if (data.fields)
          document.getElementsByName(Object.keys(data.fields)[0])[0]?.focus();
        return;
      }
      close();
      changed(remove ? day : data.item.date, data.tracks);
    } catch {
      setMessage("Could not sync. Your entries are still here. Try again.");
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }
  const zoneOptions = [
    ...new Set(
      [draft.timeZone, draft.endTimeZone, "UTC", ...zones].filter(Boolean),
    ),
  ];
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      noValidate
    >
      <fieldset disabled={saving} className="grid min-w-0 gap-4">
        <div className="grid grid-cols-2 gap-3">
          {field("kind", "Type", "select", kinds)}
          {field("status", "Status", "select", ["Pending", "Booked"])}
        </div>
        {field("title", hotel ? "Hotel name" : "Name")}
        {flight && (
          <div className="grid grid-cols-2 gap-3">
            {field("airline", "Airline")}
            {field("flightNumber", "Flight number")}
            {field("departure", "Departure airport")}
            {field("arrival", "Arrival airport")}
          </div>
        )}
        <div className="grid grid-cols-[1.25fr_1fr] gap-3">
          {field(
            "date",
            flight ? "Departure date" : hotel ? "Check-in date" : "Date",
            "date",
          )}
          {field(
            "time",
            flight ? "Departure time" : hotel ? "Check-in time" : "Start time",
            "time",
          )}
        </div>
        {flight &&
          field("timeZone", "Departure time zone", "select", zoneOptions)}
        <div className="grid grid-cols-[1.25fr_1fr] gap-3">
          {field(
            "endDate",
            flight ? "Arrival date" : hotel ? "Check-out date" : "End date",
            "date",
          )}
          {field(
            "endTime",
            flight ? "Arrival time" : hotel ? "Check-out time" : "End time",
            "time",
          )}
        </div>
        {flight
          ? field("endTimeZone", "Arrival time zone", "select", zoneOptions)
          : field("timeZone", "Time zone", "select", zoneOptions)}
        {field("location", "Location")}
        <details open={errors.notes || errors.bring ? true : undefined}>
          <summary className="min-h-9 cursor-pointer text-sm font-semibold">
            Notes & things to bring
          </summary>
          <div className="grid gap-3">
            {field("notes", "Notes", "textarea")}
            {field("bring", "Things to bring", "textarea")}
          </div>
        </details>
        {message && (
          <p role="alert" className="text-sm text-red-800">
            {message}
          </p>
        )}
        {latest && (
          <div className="grid gap-2 rounded-xl bg-canvas p-3 text-sm">
            <strong>Latest version</strong>
            <p className="wrap-anywhere">
              {[
                latest.title,
                latest.date,
                latest.time,
                latest.timeZone,
                latest.endDate,
                latest.endTime,
                latest.endTimeZone,
                latest.status,
                latest.airline,
                latest.flightNumber,
                latest.departure,
                latest.arrival,
                latest.location,
                latest.notes,
                latest.bring,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <Button
              variant="secondary"
              onClick={() => {
                setBase(latest);
                setDraft(latest);
                setLatest(undefined);
                setMessage("");
              }}
            >
              Use latest
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setBase(latest);
                setLatest(undefined);
                setMessage("");
              }}
            >
              Keep my draft
            </Button>
          </div>
        )}
        <div className="sticky bottom-0 flex gap-2 bg-surface py-2">
          {base && (
            <Button
              variant="icon"
              aria-label="Delete Trip Track"
              disabled={!!latest}
              className="text-red-800"
              onClick={() => submit(true)}
            >
              <Trash2 size={17} />
            </Button>
          )}
          <Button
            className="flex-1"
            type="submit"
            disabled={!!latest || saving}
          >
            {saving ? "Saving…" : base ? "Save changes" : "Add to Trip"}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
