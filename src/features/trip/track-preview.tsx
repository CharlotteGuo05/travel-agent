import * as Dialog from "@radix-ui/react-dialog";
import { ArrowUpRight, Download, X } from "lucide-react";
import { useEffect, useState } from "react";
import {
  safeLink,
  filesOf,
  isMailHost,
  type BookingPreview,
  type Booking,
} from "./booking";
import type { Track } from "./track";

function Attachment({
  file,
  pdf,
}: {
  pdf?: string;
  file: NonNullable<Booking["file"]>;
}) {
  return (
    <div className="grid min-w-0 gap-3">
      {pdf ? (
        <iframe
          title={file.name}
          src={pdf}
          className="h-[42dvh] w-full rounded-xl border border-line"
        />
      ) : (
        <div
          role="img"
          aria-label={file.name}
          className="h-[38dvh] rounded-xl bg-canvas bg-contain bg-center bg-no-repeat"
          style={{ backgroundImage: 'url("' + file.data + '")' }}
        />
      )}
      <div className="flex items-center gap-3 text-sm text-accent">
        {pdf && (
          <a
            href={pdf}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 font-semibold"
          >
            Open PDF
          </a>
        )}
        <a
          href={file.data}
          download={file.name}
          className="flex min-w-0 items-center gap-2"
        >
          <Download size={16} className="shrink-0" />
          <span className="truncate">Download {file.name}</span>
        </a>
      </div>
    </div>
  );
}

function BookingDetails({ path }: { path: string }) {
  const [data, setData] = useState<BookingPreview>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch(path + "?preview=1", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw Error();
        const booking: BookingPreview = await response.json();
        if (!controller.signal.aborted) setData(booking);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => {
      controller.abort();
    };
  }, [path, retry]);
  if (failed)
    return (
      <p role="alert">
        Could not load booking details.{" "}
        <button
          className="text-accent underline"
          onClick={() => {
            setFailed(false);
            setRetry(retry + 1);
          }}
        >
          Try again
        </button>
      </p>
    );
  if (!data)
    return (
      <p role="status" className="text-muted">
        Loading booking details…
      </p>
    );
  if (
    !filesOf(data).length &&
    !data.link &&
    !data.confirmation &&
    !data.gmail &&
    !data.gmailRestricted &&
    !data.sharedBookings?.length
  )
    return (
      <p className="text-sm text-muted">No private booking details yet.</p>
    );
  return (
    <>
      {data.gmailRestricted && (
        <p
          role="status"
          className="rounded-xl bg-neutral-pill p-3 text-sm text-ink"
        >
          This Gmail message belongs to another traveler. Only they can open it.
        </p>
      )}
      <Details data={data} />
      {data.sharedBookings?.map((b, i) => (
        <div key={i} className="grid min-w-0 gap-3 border-t border-line pt-3">
          <p className="text-xs text-muted">Shared with trip members</p>
          <Details data={b} />
        </div>
      ))}
    </>
  );
}
function LazyFile({
  file,
  first,
}: {
  file: NonNullable<Booking["file"]>;
  first: boolean;
}) {
  const [open, setOpen] = useState(first);
  if (!open)
    return (
      <button
        type="button"
        className="glass-pill min-h-11 rounded-xl px-3 text-left wrap-anywhere"
        onClick={() => setOpen(true)}
      >
        View {file.name}
      </button>
    );
  return <FileView file={file} />;
}
function FileView({ file }: { file: NonNullable<Booking["file"]> }) {
  const [pdf, setPdf] = useState<string>();
  const isPdf = file.data.startsWith("data:application/pdf;");
  useEffect(() => {
    if (!isPdf) return;
    const bytes = Uint8Array.from(atob(file.data.split(",")[1]), (c) =>
      c.charCodeAt(0),
    );
    const url = URL.createObjectURL(
      new Blob([bytes], { type: "application/pdf" }),
    );
    const frame = requestAnimationFrame(() => setPdf(url));
    return () => {
      cancelAnimationFrame(frame);
      URL.revokeObjectURL(url);
    };
  }, [file.data, isPdf]);
  if (file.mime === "application/pdf")
    return <Attachment file={file} pdf={file.data} />;
  if (isPdf && !pdf) return null;
  return <Attachment file={file} pdf={pdf} />;
}
function Details({ data }: { data: Booking }) {
  const gmail = data.gmail || (isMailHost(data.link) ? data.link : "");
  return (
    <>
      {gmail && isMailHost(gmail) && (
        <a
          href={gmail}
          target="_blank"
          rel="noopener noreferrer"
          className="sky-action flex min-h-11 items-center justify-center gap-2 rounded-full text-sm"
        >
          Open Gmail <ArrowUpRight size={17} />
        </a>
      )}
      {data.confirmation && (
        <p className="text-sm wrap-anywhere">
          Confirmation · <strong>{data.confirmation}</strong>
        </p>
      )}
      {data.link && !isMailHost(data.link) && safeLink(data.link) && (
        <a
          href={data.link}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-11 items-center justify-center gap-2 sky-action rounded-full text-sm font-semibold"
        >
          Open link <ArrowUpRight size={17} />
        </a>
      )}
      {filesOf(data).map((file, i) => (
        <LazyFile key={i} file={file} first={i === 0} />
      ))}
    </>
  );
}
export function FlightTimes({ track: t }: { track: Track }) {
  const days = t.endDate
    ? (Date.parse(t.endDate) - Date.parse(t.date)) / 86400000
    : 0;
  const short = (day: string) =>
    new Date(day).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  return (
    <span className="block text-sm tabular-nums wrap-anywhere">
      {t.departure} {t.time} → {t.arrival} {t.endTime}
      {days !== 0 && (
        <>
          <sup className="ml-1 font-medium text-accent">
            {days > 0 ? "+" : ""}
            {days}
          </sup>
          <span className="block text-xs text-muted">
            {short(t.date)} → {short(t.endDate)}
          </span>
        </>
      )}
    </span>
  );
}

export function TrackPreview({
  tripId,
  track: t,
  event,
}: {
  tripId: string;
  track: Track;
  event?: string;
}) {
  const path = "/api/trips/" + tripId + "/tracks/" + t.id;
  return (
    <Dialog.Root>
      <Dialog.Trigger
        aria-label={["View", event, t.title].filter(Boolean).join(" ")}
        className="absolute inset-0 cursor-pointer rounded-2xl hover:bg-black/[.025] focus-visible:ring-2 focus-visible:ring-accent"
      />
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/25" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 grid max-h-[88dvh] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto glass glass-sheet pop-in rounded-3xl p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="mb-1 text-xs text-muted capitalize">
                {event ||
                  (t.activityType && t.activityType !== "Other"
                    ? t.activityType
                    : t.hotelMode === "rest"
                      ? "Hotel rest"
                      : t.kind)}{" "}
                {t.hotelMode !== "rest" &&
                  t.planningState !== "wishlist" &&
                  "· " + t.status}
              </p>
              <Dialog.Title className="text-xl font-semibold wrap-anywhere">
                {t.title}
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-muted">
                {t.planningState === "wishlist" ? (
                  "Wishlist"
                ) : t.kind === "hotel" && t.endDate ? (
                  <>
                    <span className="block">
                      Check-in · {t.date} {t.time || "Anytime"}
                    </span>
                    <span className="block">
                      Check-out · {t.endDate} {t.endTime || "Anytime"}
                    </span>
                  </>
                ) : t.kind === "flight" && t.endTime ? (
                  <>
                    {t.date} · Local times
                    <FlightTimes track={t} />
                  </>
                ) : (
                  <>
                    {t.date} · {t.time || "Anytime"}
                    {t.endDate && t.endDate !== t.date ? " → " + t.endDate : ""}
                    {t.endTime
                      ? (t.endDate && t.endDate !== t.date ? " · " : " → ") +
                        t.endTime
                      : ""}
                  </>
                )}
                {t.estimatedMinutes &&
                  " · " + t.estimatedMinutes + " min estimated"}{" "}
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Close"
              className="grid size-11 shrink-0 place-items-center glass rounded-full"
            >
              <X size={18} />
            </Dialog.Close>
          </div>
          {t.location && (
            <a
              className="text-sm text-accent wrap-anywhere"
              href={
                "https://www.google.com/maps/search/?api=1&query=" +
                encodeURIComponent(t.location) +
                (t.placeId
                  ? "&query_place_id=" + encodeURIComponent(t.placeId)
                  : "")
              }
              target="_blank"
              rel="noopener noreferrer"
            >
              {t.location} ↗
            </a>
          )}
          <div className="grid min-w-0 gap-3 rounded-2xl bg-white p-3">
            <BookingDetails key={path} path={path} />
          </div>
          {t.notes && (
            <p className="text-sm whitespace-pre-wrap wrap-anywhere">
              {t.notes}
            </p>
          )}
          {t.bring && (
            <p className="text-sm whitespace-pre-wrap wrap-anywhere">
              Bring · {t.bring}
            </p>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
