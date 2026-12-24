import { uploadBooking } from "./upload-booking";
import { BookingFields } from "./booking-fields";
import { TimePicker } from "../../components/ui/pickers";
import { useRef, useState, useEffect } from "react";
import {
  Ellipsis,
  Plus,
  Trash2,
  ChevronLeft,
  Plane,
  BedDouble,
  Utensils,
  Shapes,
  Paperclip,
  X,
  ArrowUpRight,
} from "lucide-react";
import { TrackDays } from "./track-days";
import { LocationSearch } from "./location-search";
import { Button } from "../../components/ui/primitives";
import * as Dialog from "@radix-ui/react-dialog";
import {
  emptyBooking,
  filesOf,
  linkError,
  safeLink,
  type Booking,
  type FlightInfo,
} from "./booking";
import {
  activityTypes,
  checkoutDay,
  blankTrack,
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
  insert?: import("./placement").Target;
  signature?: string;
  hotels: Track[];
  restAt?: Track;
  wishlist?: boolean;
  track?: Track;
  event?: string;
  ending?: boolean;
  changed: (
    day: string,
    tracks: Track[],
    gallery: string[] | undefined,
    dates: { startDate: string; endDate: string },
  ) => void;
};

export function TrackEditor(props: Props) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!saving) setOpen(next);
      }}
    >
      <Dialog.Trigger asChild>
        {props.restAt ? (
          <button
            type="button"
            className="glass-pill relative mt-3 inline-flex min-h-10 items-center gap-1 rounded-full px-3 text-sm font-semibold text-accent"
          >
            <Plus size={16} />
            Add rest
          </button>
        ) : props.insert ? (
          <button
            type="button"
            className={
              props.insert.before
                ? "grid size-11 place-items-center rounded-full text-muted hover:bg-baby-blue"
                : "flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl hover:bg-baby-blue"
            }
            aria-label={props.insert.before ? "Add here" : undefined}
          >
            <Plus size={17} />
            {!props.insert.before && "Add at end"}
          </button>
        ) : props.track ? (
          <button
            aria-label={["Edit", props.event, props.track.title]
              .filter(Boolean)
              .join(" ")}
            className="relative -my-2.5 -mr-2.5 grid size-11 place-items-center rounded-full hover:bg-neutral-pill"
          >
            <Ellipsis size={17} />
          </button>
        ) : (
          <Button className="ml-auto">
            <Plus size={16} />
            {props.wishlist ? "Add to Wishlist" : "Add to Itinerary"}
          </Button>
        )}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/25" />
        <Dialog.Content
          aria-describedby={undefined}
          className="glass glass-sheet pop-in safe-bottom fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[92dvh] max-w-lg overflow-y-auto rounded-t-3xl bg-white shadow-xl"
        >
          {open && (
            <Editor
              {...props}
              saving={saving}
              setSaving={setSaving}
              close={() => setOpen(false)}
            />
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

type Step =
  | "options"
  | "date"
  | "number"
  | "failed"
  | "match"
  | "details"
  | "status"
  | "time"
  | "booking"
  | "review";
const labels: Record<Step, string> = {
  options: "Itinerary options",
  date: "Departure date",
  number: "Flight number",
  failed: "Failed to import",
  match: "Select your flight",
  details: "Details",
  status: "Booking status",
  time: "Local times",
  booking: "Booking details",
  review: "Review",
};
function Editor({
  tripId,
  first,
  last,
  day,
  zone,
  ending,
  wishlist = false,
  restAt,
  hotels,
  insert,
  signature,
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
    planningState: wishlist ? "wishlist" : "itinerary",
    date: wishlist ? "" : day,
    timeZone: zone,
    endTimeZone: zone,
    ...track,
    ...(restAt
      ? {
          kind: "hotel",
          hotelMode: "rest",
          title: restAt.title,
          placeId: restAt.placeId,
          location: restAt.location,
          timeZone: restAt.timeZone,
        }
      : {}),
  }));
  const [base, setBase] = useState(track);
  const [latest, setLatest] = useState<Track>();
  const [errors, setErrors] = useState<Problems>({});
  const [message, setMessage] = useState("");
  const requestId = useRef("");
  const lock = useRef(false);
  const activity = draft.kind === "activity";
  const flight = draft.kind === "flight",
    hotel = draft.kind === "hotel";
  const rest = draft.hotelMode === "rest";
  const restaurant = draft.kind === "restaurant";
  const simple = restaurant || hotel;
  const [resolving, resolve] = useState(false);
  const [fallback, warn] = useState(false);
  const lookup = useRef(0);
  const input =
    "mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-line bg-transparent px-3 py-2 text-base font-normal";
  const [steps, setSteps] = useState<Step[]>(
    track || restAt ? ["review"] : ["options"],
  );
  const step = steps[steps.length - 1];
  const quick = !wishlist && simple && !base && !steps.includes("review");
  const finish = quick && step === "time";
  const [options, setOptions] = useState<FlightInfo[]>([]);
  const [booking, setBooking] = useState<Booking>(emptyBooking);
  const [loaded, setLoaded] = useState(!track);
  const [searching, setSearching] = useState(false);
  const [imported, setImported] = useState(false);
  const [retry, setRetry] = useState(0);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus();
    title.current?.scrollIntoView({ block: "nearest" });
  }, [step]);
  useEffect(() => {
    if (!track) return;
    const controller = new AbortController();
    fetch("/api/trips/" + tripId + "/tracks/" + track.id, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const b = await r.json();
        if (!controller.signal.aborted) {
          setBooking(b);
          setLoaded(true);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setMessage("Could not load private details.");
      });
    return () => controller.abort();
  }, [track, tripId, retry]);
  function go(page: Step) {
    setMessage("");
    setErrors({});
    setSteps((prev) =>
      prev.includes(page) && (!prev.includes("review") || page === "review")
        ? prev.slice(0, prev.indexOf(page) + 1)
        : [...prev, page],
    );
  }
  function back() {
    lookup.current++;
    resolve(false);
    setMessage("");
    setErrors({});
    setSteps((prev) => prev.slice(0, -1));
  }
  function start(kind: string) {
    warn(false);
    setDraft({
      ...blankTrack,
      kind,
      time: !wishlist && kind === "hotel" ? "15:00" : "",
      endTime: !wishlist && kind === "hotel" ? "11:00" : "",
      endDate: !wishlist && kind === "hotel" ? checkoutDay(day) : "",
      activityType: kind === "activity" ? "Other" : "",
      planningState: wishlist ? "wishlist" : "itinerary",
      date: wishlist ? "" : day,
      timeZone: zone,
      endTimeZone: zone,
    });
    setImported(false);
    setBooking(emptyBooking);
    requestId.current = "";
    go(!wishlist && kind === "flight" ? "date" : "details");
  }
  function loadFlight(info: FlightInfo) {
    setDraft((prev) => ({ ...prev, ...info }));
    setImported(true);
    go("status");
  }
  async function search() {
    const number = draft.flightNumber.replace(/\s+/g, "").toUpperCase();
    if (!/^[A-Z0-9]{2,3}\d{1,4}[A-Z]?$/.test(number)) {
      setErrors({
        flightNumber: "Include the airline code, for example UA123.",
      });
      return;
    }
    setSearching(true);
    try {
      const response = await fetch("/api/trips/" + tripId + "/flights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ number, date: draft.date }),
      });
      if (response.status === 504) {
        go("failed");
        setMessage(
          "Flight search timed out. Try again or enter the flight manually.",
        );
        return;
      }
      if (!response.ok) throw Error();
      const { options: matches } = await response.json();
      if (!matches.length) {
        go("failed");
        setMessage("No flight found for this date and number.");
        return;
      }
      if (matches.length === 1) loadFlight(matches[0]);
      else {
        setOptions(matches);
        go("match");
      }
    } catch {
      go("failed");
      setMessage(
        "Flight search is unavailable. Try again or enter the flight manually.",
      );
    } finally {
      setSearching(false);
    }
  }
  function issuesFor(keys: (keyof Fields)[]) {
    const all = validateTrack(draft);
    const found = Object.fromEntries(
      keys.filter((k) => all[k]).map((k) => [k, all[k]]),
    );
    setErrors(found);
    return !!Object.keys(found).length;
  }
  function correct(issues: Problems) {
    const key = Object.keys(issues)[0];
    const dest =
      simple && ["date", "endDate"].includes(key)
        ? "time"
        : flight && key === "date" && !base
          ? "date"
          : ["time", "endTime", "endTimeZone", "timeZone"].includes(key) ||
              (flight && key === "endDate")
            ? "time"
            : "details";
    go(dest);
    setErrors(issues);
  }
  function set(key: keyof Fields, value: string) {
    const next = { ...draft, [key]: value };
    if (
      key === "date" &&
      hotel &&
      !rest &&
      (!next.endDate ||
        next.endDate <= value ||
        (!base && next.endDate === checkoutDay(draft.date)))
    )
      next.endDate = checkoutDay(value);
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
    if (key === "date" || key === "endDate")
      return (
        <TrackDays
          label={label}
          value={draft[key]}
          first={first}
          last={last}
          onChange={(day) => set(key, day)}
          error={errors[key]}
        />
      );
    if (type === "time")
      return (
        <TimePicker
          label={label}
          value={draft[key]}
          onChange={(time) => set(key, time)}
          error={errors[key]}
        />
      );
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
          <input {...props} type={type} />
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
      if (!loaded) return;
      if (linkError(booking)) {
        go("booking");
        setMessage(linkError(booking));
        return;
      }
      const issues = validateTrack(draft);
      setErrors(issues);
      if (Object.keys(issues).length) {
        correct(issues);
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
            insert,
            signature,
            booking: remove
              ? undefined
              : await uploadBooking(tripId, booking, setMessage),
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
        if (data.fields) correct(data.fields);
        return;
      }
      close();
      changed(
        remove || wishlist
          ? day
          : ending
            ? data.item.endDate || day
            : data.item.date,
        data.tracks,
        data.gallery,
        data.dates,
      );
    } catch {
      setMessage("Could not sync. Your entries are still here. Try again.");
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }
  const pill =
    "inline-flex min-h-11 items-center justify-center gap-2 glass-pill rounded-full bg-neutral-pill px-4 py-2 text-sm font-semibold text-ink hover:bg-neutral-200";
  const summary = (
    <div className="grid gap-1 glass-widget rounded-2xl bg-neutral-pill p-4 text-sm wrap-anywhere">
      <strong className="text-lg">{draft.title || draft.flightNumber}</strong>
      {draft.location && draft.location !== draft.title && (
        <span>{draft.location}</span>
      )}
      {flight && (draft.departure || draft.arrival) && (
        <span>
          {draft.departure} → {draft.arrival}
        </span>
      )}
      <span>
        {wishlist ? "Wishlist" : draft.date + " " + (draft.time || "Anytime")}
      </span>
      {(draft.endDate || draft.endTime) && (
        <span>
          {draft.endDate || draft.date} {draft.endTime}
        </span>
      )}
    </div>
  );
  const locationField = (
    <LocationSearch
      tripId={tripId}
      airport={flight}
      value={draft.location}
      onChange={(location, placeId) => {
        const token = ++lookup.current;
        warn(false);
        const useZone = !flight || (!imported && !base);
        if (placeId && useZone) {
          resolve(true);
          fetch("/api/trips/" + tripId + "/places", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ placeId }),
            signal: AbortSignal.timeout(5500),
          })
            .then(async (r) => (r.ok ? (await r.json()).timeZone : null))
            .catch(() => null)
            .then((timeZone) => {
              if (token !== lookup.current) return;
              if (timeZone)
                setDraft((prev) =>
                  prev.placeId === placeId ? { ...prev, timeZone } : prev,
                );
              else warn(true);
              resolve(false);
            });
        }
        if (placeId && quick) go(rest ? "review" : "status");
        setDraft((prev) => ({
          ...prev,
          location,
          placeId,
          timeZone: useZone ? zone : prev.timeZone,
          title:
            !flight && (quick || !prev.title || prev.title === prev.location)
              ? location
              : prev.title,
        }));
        setErrors({});
      }}
    />
  );
  function next() {
    if (searching || saving || resolving) return;
    if (finish) {
      void submit();
      return;
    }
    if (step === "details" && wishlist) {
      if (
        !issuesFor([
          "title",
          "location",
          "activityType",
          "notes",
          "bring",
          "airline",
          "flightNumber",
          "departure",
          "arrival",
        ])
      )
        go("review");
      return;
    }
    if (step === "details" && simple) {
      if (!draft.location.trim() && !draft.title.trim()) {
        setMessage("Enter a location.");
        return;
      }
      if (!issuesFor(["title", "location", "notes", "bring"]))
        go(quick && !rest ? "status" : "review");
      return;
    }
    if (step === "date" && !issuesFor(["date", "location"])) go("number");
    if (step === "number") void search();
    if (
      step === "details" &&
      !issuesFor([
        "title",
        "activityType",
        ...(activity ? ["time" as const] : []),
        "date",
        "location",
        "airline",
        "flightNumber",
        "departure",
        "arrival",
        "bring",
        "notes",
        ...(hotel ? ["endDate" as const] : []),
      ])
    )
      go(base || steps.includes("review") ? "review" : "status");
    if (
      step === "time" &&
      !issuesFor([
        "date",
        "time",
        "endTime",
        "timeZone",
        "endTimeZone",
        "endDate",
      ])
    )
      go(
        draft.status === "pending" || steps.includes("review")
          ? "review"
          : "booking",
      );
    if (step === "booking") {
      if (linkError(booking)) {
        setMessage(linkError(booking));
        return;
      }
      if (quick) back();
      else go("review");
    }
    if (step === "review") void submit();
  }
  return (
    <div className="px-6 pt-6 pb-7">
      <header className="mb-5 grid grid-cols-[40px_1fr_40px] items-center gap-2">
        {steps.length === 1 ? (
          <Dialog.Close
            aria-label="Close"
            className="grid size-11 place-items-center glass-pill rounded-full bg-neutral-pill"
          >
            <X size={19} />
          </Dialog.Close>
        ) : (
          <button
            disabled={saving || searching}
            aria-label="Back"
            className="grid size-11 place-items-center glass-pill rounded-full bg-neutral-pill"
            onClick={back}
          >
            <ChevronLeft size={20} />
          </button>
        )}
        <Dialog.Title
          ref={title}
          tabIndex={-1}
          className="text-center text-lg font-semibold outline-none"
        >
          {rest && step === "review"
            ? "Hotel rest"
            : step === "time" && simple
              ? hotel
                ? "Hotel stay"
                : "Reservation"
              : step === "details"
                ? hotel
                  ? "Hotel"
                  : flight
                    ? "Flight"
                    : draft.kind === "restaurant"
                      ? "Restaurant"
                      : activity
                        ? base
                          ? "Edit activity"
                          : "Add an activity"
                        : "Reservation"
                : step === "review" && base
                  ? "Edit Trip Track"
                  : step === "options" && wishlist
                    ? "Add to Wishlist"
                    : labels[step]}
        </Dialog.Title>
        {steps.length > 1 && (
          <Dialog.Close
            aria-label="Close"
            className="grid size-11 place-items-center"
          >
            <X size={18} />
          </Dialog.Close>
        )}
      </header>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          next();
        }}
        noValidate
      >
        <fieldset
          disabled={saving || searching || resolving}
          className="grid min-w-0 grid-cols-1 gap-4"
        >
          {step === "options" && (
            <p className="text-center text-sm text-muted">
              {wishlist ? "Wishlist · No date needed" : "Itinerary · " + day}
            </p>
          )}
          {step === "options" && (
            <div className="flex flex-wrap gap-2 pb-3">
              {(
                [
                  ["flight", "Flight", Plane],
                  ["hotel", "Hotel", BedDouble],
                  ["restaurant", "Restaurant", Utensils],
                  ["activity", "Activity", Shapes],
                ] as const
              ).map(([kind, label, Icon]) => (
                <button
                  type="button"
                  className={pill}
                  key={kind}
                  onClick={() => start(kind)}
                >
                  <Icon size={22} />
                  {label}
                </button>
              ))}
            </div>
          )}
          {step === "date" && (
            <>
              {locationField}
              {field("date", "Departure date", "date")}
            </>
          )}
          {step === "number" && (
            <>
              {field("flightNumber", "Flight number")}
              <p className="text-sm text-muted">
                Include the airline code, e.g. UA123 · {draft.date}
              </p>
            </>
          )}
          {step === "failed" && (
            <>
              <p role="alert">{message}</p>
              <Button onClick={() => go("number")}>Try again</Button>
              <Button
                variant="secondary"
                onClick={() => {
                  setImported(false);
                  setDraft({
                    ...draft,
                    title: draft.flightNumber,
                    departure: "",
                    arrival: "",
                    time: "",
                    endTime: "",
                    endDate: "",
                    airline: "",
                  });
                  go("details");
                }}
              >
                Enter manually
              </Button>
            </>
          )}
          {step === "match" &&
            options.map((option, i) => (
              <Button
                key={i}
                variant="secondary"
                onClick={() => loadFlight(option)}
              >
                {option.departure} {option.time} → {option.arrival}{" "}
                {option.endTime}
              </Button>
            ))}
          {step === "details" && (
            <>
              {activity && <h3 className="font-semibold">Activity details</h3>}
              {hotel && !base && !restAt && (
                <div
                  role="group"
                  aria-label="Hotel option"
                  className="flex gap-2"
                >
                  {["Stay", "Rest"].map((label) => (
                    <button
                      key={label}
                      type="button"
                      className={
                        pill +
                        " aria-pressed:bg-baby-blue aria-pressed:ring-1 aria-pressed:ring-accent"
                      }
                      aria-pressed={(label === "Rest") === rest}
                      onClick={() => {
                        const isRest = label === "Rest";
                        if (rest === isRest) return;
                        setDraft((prev) => ({
                          ...prev,
                          hotelMode: isRest ? "rest" : "",
                          time: isRest || wishlist ? "" : "15:00",
                          endTime: isRest || wishlist ? "" : "11:00",
                          endDate:
                            isRest || wishlist ? "" : checkoutDay(prev.date),
                        }));
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
              {rest && !base && !restAt && hotels.length > 0 && (
                <div
                  role="group"
                  aria-label="Hotels in this trip"
                  className="grid min-w-0 gap-2"
                >
                  <p className="text-sm font-semibold">Hotels in this trip</p>
                  <div className="grid max-h-[30dvh] gap-2 overflow-y-auto p-1">
                    {hotels.map((h) => (
                      <button
                        type="button"
                        key={h.id}
                        className="glass-widget flex min-h-14 items-center gap-3 rounded-2xl px-4 py-3 text-left hover:bg-baby-blue"
                        onClick={() => {
                          lookup.current++;
                          warn(false);
                          setDraft((prev) => ({
                            ...prev,
                            title: h.title,
                            location: h.location,
                            placeId: h.placeId,
                            timeZone: h.timeZone,
                          }));
                          go("review");
                        }}
                      >
                        <BedDouble size={22} className="shrink-0 text-accent" />
                        <span className="grid min-w-0 gap-0.5 wrap-anywhere">
                          <strong>{h.title}</strong>
                          {h.location && h.location !== h.title && (
                            <span className="text-xs text-muted">
                              {h.location}
                            </span>
                          )}
                          <span className="text-xs text-muted">
                            {h.planningState === "wishlist"
                              ? "Wishlist"
                              : h.date + (h.endDate ? " – " + h.endDate : "")}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-muted">
                    Or search for another hotel
                  </p>
                </div>
              )}
              {locationField}
              {activity ? (
                <>
                  <label className="grid rounded-xl border border-line px-4 py-2 text-xs text-muted focus-within:ring-2">
                    Activity type
                    <select
                      aria-label="Activity type"
                      className="w-full bg-transparent text-base text-ink outline-none"
                      value={draft.activityType || "Other"}
                      onChange={(e) => set("activityType", e.target.value)}
                    >
                      {activityTypes.map((type) => (
                        <option key={type}>{type}</option>
                      ))}
                    </select>
                  </label>
                  {!wishlist && (
                    <div className="grid min-w-0 grid-cols-1 gap-3">
                      {field("date", "Date", "date")}
                      {field("time", "Time", "time")}
                    </div>
                  )}
                  {field("title", wishlist ? "Name" : "Itinerary title")}
                  {field("notes", "Activity description", "textarea")}
                  <details open={errors.bring ? true : undefined}>
                    <summary className="cursor-pointer text-sm font-semibold">
                      Things to bring
                    </summary>
                    {field("bring", "Things to bring", "textarea")}
                  </details>
                </>
              ) : quick ? null : (
                <>
                  {field(
                    "title",
                    hotel
                      ? "Hotel name"
                      : draft.kind === "restaurant"
                        ? "Restaurant name"
                        : "Name",
                  )}
                  {!wishlist &&
                    !simple &&
                    (!flight || base || steps.includes("review")) &&
                    field(
                      "date",
                      hotel
                        ? "Check-in date"
                        : flight
                          ? "Departure date"
                          : "Date",
                      "date",
                    )}

                  {flight && (
                    <div className="grid grid-cols-2 gap-3">
                      {field("airline", "Airline")}
                      {field("flightNumber", "Flight number")}
                      {field("departure", "Departure airport")}
                      {field("arrival", "Arrival airport")}
                    </div>
                  )}

                  <details
                    open={errors.notes || errors.bring ? true : undefined}
                  >
                    <summary className="cursor-pointer text-sm font-semibold">
                      Notes & things to bring
                    </summary>
                    {field("notes", "Notes", "textarea")}
                    {field("bring", "Things to bring", "textarea")}
                  </details>
                </>
              )}
            </>
          )}
          {step === "status" && (
            <>
              {simple ? (
                <strong className="wrap-anywhere">{draft.title}</strong>
              ) : (
                summary
              )}
              <div className="grid grid-cols-2 gap-3">
                {["Pending", "Booked"].map((label) => (
                  <button
                    type="button"
                    key={label}
                    className={`${pill} ${label.toLowerCase()}`}
                    onClick={() => {
                      set("status", label.toLowerCase());
                      go(
                        activity
                          ? label === "Booked"
                            ? "booking"
                            : "review"
                          : label === "Booked" && imported
                            ? "booking"
                            : "time",
                      );
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </>
          )}
          {step === "time" && (
            <>
              {simple && (
                <strong className="wrap-anywhere">{draft.title}</strong>
              )}
              {field(
                "date",
                hotel ? "Check-in date" : flight ? "Departure date" : "Date",
                "date",
              )}
              {field(
                "time",
                flight
                  ? "Departure time"
                  : hotel
                    ? "Check-in time"
                    : restaurant
                      ? "Reservation time"
                      : "Start time",
                "time",
              )}
              {!restaurant && (
                <>
                  {field(
                    "endDate",
                    flight
                      ? "Arrival date"
                      : hotel
                        ? "Check-out date"
                        : "End date",
                    "date",
                  )}
                  {field(
                    "endTime",
                    flight
                      ? "Arrival time"
                      : hotel
                        ? "Check-out time"
                        : "End time",
                    "time",
                  )}
                  {!flight && !hotel && draft.endDate && (
                    <button type="button" onClick={() => set("endDate", "")}>
                      Clear end date
                    </button>
                  )}
                </>
              )}
              {finish && (
                <button
                  className="justify-self-start text-sm font-medium text-accent"
                  type="button"
                  onClick={() => go("booking")}
                >
                  + Booking details (optional)
                </button>
              )}
            </>
          )}
          {step === "booking" && (
            <BookingFields
              booking={booking}
              setBooking={setBooking}
              input={input}
              setMessage={setMessage}
            />
          )}
          {step === "review" && (
            <>
              {summary}
              {rest && !wishlist && field("date", "Rest date", "date")}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={pill}
                  onClick={() => go("details")}
                >
                  Edit details
                </button>
                {!wishlist && !rest && (
                  <button
                    type="button"
                    className={pill}
                    onClick={() => go("time")}
                  >
                    Edit times
                  </button>
                )}
                {!wishlist && !rest && (
                  <button
                    type="button"
                    className={pill + " capitalize"}
                    onClick={() => go("status")}
                  >
                    {draft.status}
                  </button>
                )}
                {loaded && (
                  <button
                    type="button"
                    className={pill}
                    onClick={() => go("booking")}
                  >
                    <Paperclip size={15} />
                    Booking details
                  </button>
                )}
              </div>
              {booking.confirmation && (
                <p className="wrap-anywhere text-sm">
                  Confirmation · {booking.confirmation}
                </p>
              )}
              {booking.link && safeLink(booking.link) && (
                <a
                  className="flex items-center gap-1 text-accent"
                  href={booking.link}
                  rel="noreferrer noopener"
                  target="_blank"
                >
                  Open link <ArrowUpRight size={16} />
                </a>
              )}
              {booking.gmail && safeLink(booking.gmail) && (
                <a
                  href={booking.gmail}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent"
                >
                  Open Gmail ↗
                </a>
              )}
              {filesOf(booking).map((file, i) => (
                <a
                  key={i}
                  className="text-accent wrap-anywhere"
                  href={file.source ? undefined : file.data}
                  onClick={
                    file.source
                      ? () => {
                          const url = URL.createObjectURL(file.source!);
                          const link = document.createElement("a");
                          link.download = file.name;
                          link.href = url;
                          link.click();
                          setTimeout(() => URL.revokeObjectURL(url), 10000);
                        }
                      : undefined
                  }
                  download={file.name}
                >
                  Download {file.name}
                </a>
              ))}
              {!loaded && (
                <Button
                  variant="secondary"
                  onClick={() => setRetry((n) => n + 1)}
                >
                  Reload booking details
                </Button>
              )}
            </>
          )}
          {fallback && (
            <p role="status" className="text-xs text-muted">
              Using Trip local time. Location time unavailable.
            </p>
          )}
          {(step === "review" || finish) && (
            <DurationPills
              value={draft.estimatedMinutes}
              change={(v) => set("estimatedMinutes", v)}
            />
          )}
          {message && step !== "failed" && (
            <p role="alert" className="text-sm text-red-800">
              {message}
            </p>
          )}
          {latest && (
            <div className="grid gap-2 rounded-xl bg-neutral-pill p-3 text-sm">
              <strong>Latest version</strong>
              <p className="wrap-anywhere">
                {[
                  latest.title,
                  latest.date,
                  latest.time,

                  latest.endDate,
                  latest.endTime,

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

          {!["options", "failed", "match", "status"].includes(step) && (
            <div className="flex gap-2">
              {base && step === "review" && (
                <Button
                  aria-label="Delete Trip Track"
                  variant="icon"
                  className="text-red-800"
                  disabled={!!latest}
                  onClick={() => submit(true)}
                >
                  <Trash2 size={17} />
                </Button>
              )}
              <Button
                className="flex-1"
                type="submit"
                disabled={
                  saving ||
                  searching ||
                  !!latest ||
                  (step === "review" && !loaded)
                }
              >
                {searching
                  ? "Searching…"
                  : step === "number"
                    ? "Find flight"
                    : step === "review" || finish
                      ? saving
                        ? "Saving…"
                        : base
                          ? "Save changes"
                          : wishlist
                            ? "Add to Wishlist"
                            : "Add to Itinerary"
                      : step === "booking" &&
                          !filesOf(booking).length &&
                          !booking.gmail &&
                          !booking.link &&
                          !booking.confirmation
                        ? "Skip"
                        : "Continue"}
              </Button>
            </div>
          )}
        </fieldset>
      </form>
    </div>
  );
}

const durations = ["15", "30", "45", "60", "90", "120", "180"];
function DurationPills({
  value,
  change,
}: {
  value: string;
  change: (v: string) => void;
}) {
  const [custom, showCustom] = useState(!!value && !durations.includes(value));
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-semibold">
        Estimated duration{" "}
        <span className="font-normal text-muted">· Optional</span>
      </legend>
      <div className="flex flex-wrap gap-2">
        {[...durations, "Custom"].map((n) => {
          const other = n === "Custom";
          const active = other ? custom : !custom && value === n;
          return (
            <button
              type="button"
              key={n}
              aria-pressed={active}
              className="glass-pill min-h-11 rounded-full bg-neutral-pill px-3 text-sm aria-pressed:bg-baby-blue aria-pressed:ring-1 aria-pressed:ring-accent"
              onClick={() => {
                showCustom(other && !active);
                change(other || active ? "" : n);
              }}
            >
              {other
                ? n
                : Number(n) % 60 === 0
                  ? Number(n) / 60 + " hr"
                  : n + " min"}
            </button>
          );
        })}
      </div>
      {custom && (
        <label className="text-sm">
          Minutes{" "}
          <input
            className="min-h-11 w-28 rounded-xl border border-line px-3"
            inputMode="numeric"
            value={value}
            onChange={(e) => {
              const v = e.target.value;
              if (!v || /^[1-9]\d{0,8}$/.test(v)) change(v);
            }}
          />
        </label>
      )}
    </fieldset>
  );
}
