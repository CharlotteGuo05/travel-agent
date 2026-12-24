import { useRef, useState, useEffect } from "react";
import { GripVertical } from "lucide-react";
import {
  bands,
  daySignature,
  eventKey,
  periods,
  placement,
  type Target,
} from "./placement";
import { timelineForDay, timelineRows } from "./timeline";
import type { Track } from "./track";

type Change = (
  day: string,
  tracks: Track[],
  gallery: string[] | undefined,
  dates: { startDate: string; endDate: string },
) => void;
type Move = { track: Track; target: Target };
export function usePlanner(
  tripId: string,
  tracks: Track[],
  day: string,
  changed: Change,
  expand: (open: boolean) => void,
) {
  const [preview, setPreview] = useState<Track[]>();
  const [notice, notify] = useState("");
  const [retry, setRetry] = useState<Move>();
  const [conflict, setConflict] = useState(false);
  const [destination, setDestination] = useState("");
  const [menu, setMenu] = useState<Track>();
  const lock = useRef(false);
  const cleanup = useRef<() => void>(() => {});
  useEffect(() => () => cleanup.current(), []);
  useEffect(() => {
    if (!notice.endsWith("· Saved")) return;
    const timer = setTimeout(() => notify(""), 2600);
    return () => clearTimeout(timer);
  }, [notice]);
  const rows = timelineRows(timelineForDay(tracks, day));
  async function move(track: Track, target: Target) {
    if (lock.current) return;
    setMenu(undefined);
    setDestination("");
    setConflict(false);
    setRetry(undefined);
    if (target.before === track.id) return;
    if (track.savedDay && target.day && target.day !== track.savedDay) {
      notify("Restore on " + track.savedDay + " to keep the fixed time.");
      return;
    }
    if (track.savedDay && target.day) target = { day: track.savedDay };
    if ((track.time || track.endDate) && target.day) {
      notify("Fixed schedule · Edit times to change this plan.");
      return;
    }
    if (!target.day && track.planningState === "wishlist") return;
    lock.current = true;
    notify("Saving…");
    try {
      if (!track.savedDay) {
        const pos = target.day
          ? placement(tracks, track.id, target)
          : { rank: null, band: null };
        setPreview(
          tracks.map((t) =>
            t.id !== track.id
              ? t
              : {
                  ...track,
                  ...pos,
                  planningState: target.day ? "itinerary" : "wishlist",
                  date: target.day,
                },
          ),
        );
      }
      const res = await fetch("/api/trips/" + tripId + "/tracks/" + track.id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          version: track.version,
          move: target,
          signature: daySignature(tracks, target.day),
        }),
        signal: AbortSignal.timeout(12000),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409) setConflict(true);
        if (res.status >= 500) setRetry({ track, target });
        notify(data.error || "Move not saved.");
        return;
      }
      changed(target.day || day, data.tracks, data.gallery, data.dates);
      expand(false);
      notify(
        (target.day ? "Added to " + target.day : "Moved to Wishlist") +
          " · Saved",
      );
    } catch {
      notify("Not saved. Check your connection.");
      setRetry({ track, target });
    } finally {
      lock.current = false;
      setPreview(undefined);
    }
  }
  function begin(e: React.PointerEvent<HTMLButtonElement>, track: Track) {
    if (lock.current || !e.isPrimary || e.button !== 0) return;
    cleanup.current();
    const grip = e.currentTarget;
    const { pointerId } = e;
    grip.setPointerCapture(pointerId);
    const source = grip.closest<HTMLElement>("[data-move-card]");
    source?.setAttribute("data-moving", "pressed");
    let target: HTMLElement | undefined;
    function dropAt(x: number, y: number) {
      return document
        .elementFromPoint(x, y)
        ?.closest<HTMLElement>("[data-drop]");
    }
    function highlight(x: number, y: number) {
      const zone = dropAt(x, y);
      const next = zone?.matches(".trip-timeline")
        ? zone.lastElementChild
        : zone?.matches("li")
          ? (zone.querySelector("[data-move-card]") ?? zone)
          : zone;
      const card =
        next instanceof HTMLElement && next !== source && !next.contains(source)
          ? next
          : undefined;
      if (target === card) return;
      target?.removeAttribute("data-move-target");
      target = card;
      target?.setAttribute("data-move-target", "");
    }
    let started = false;
    function start() {
      started = true;
      source?.setAttribute("data-moving", "dragging");
      expand(false);
      notify("");
    }
    const timer =
      e.pointerType === "touch" ? setTimeout(start, 300) : undefined;
    let scrollTimer: number | undefined;
    function motion(ev: PointerEvent) {
      if (ev.pointerId !== pointerId) return;
      if (ev.buttons === 0) return stop();
      if (
        !started &&
        Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 5
      ) {
        if (timer) return stop();
        start();
      }
      if (!started) return;
      ev.preventDefault();
      const { clientX: x, clientY: y } = ev;
      highlight(x, y);
      clearInterval(scrollTimer);
      if (y < 55 || y > innerHeight - 75)
        scrollTimer = window.setInterval(() => {
          window.scrollBy(0, y < 55 ? -14 : 14);
          highlight(x, y);
        }, 20);
    }
    function stop() {
      clearInterval(scrollTimer);
      clearTimeout(timer);
      source?.removeAttribute("data-moving");
      target?.removeAttribute("data-move-target");
      window.removeEventListener("pointermove", motion);
      window.removeEventListener("pointerup", finish, true);
      window.removeEventListener("pointercancel", cancel, true);
      grip.removeEventListener("lostpointercapture", cancel);
      if (grip.hasPointerCapture(pointerId))
        grip.releasePointerCapture(pointerId);
      cleanup.current = () => {};
      window.removeEventListener("keydown", escape);
      window.removeEventListener("blur", stop);
    }
    function cancel(ev: PointerEvent) {
      if (ev.pointerId === pointerId) stop();
    }
    function escape(ev: KeyboardEvent) {
      if (ev.key === "Escape") stop();
    }
    function finish(ev: PointerEvent) {
      if (ev.pointerId !== pointerId) return;
      stop();
      if (started) {
        const hover = dropAt(ev.clientX, ev.clientY);
        ev.preventDefault();
        if (hover) void move(track, JSON.parse(hover.dataset.drop!));
      } else if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 6)
        setMenu(track);
    }
    cleanup.current = stop;
    window.addEventListener("pointermove", motion, { passive: false });
    window.addEventListener("pointerup", finish, true);
    window.addEventListener("pointercancel", cancel, true);
    grip.addEventListener("lostpointercapture", cancel);
    window.addEventListener("keydown", escape);
    window.addEventListener("blur", stop);
  }
  function handle(t: Track) {
    return (
      <button
        type="button"
        className="relative grid min-h-11 min-w-8 cursor-grab touch-none place-items-center rounded-full text-muted select-none active:cursor-grabbing"
        aria-label={"Move " + t.title}
        title="Drag or tap to move"
        disabled={!!preview}
        onPointerDown={(e) => begin(e, t)}
        onClick={(e) => {
          if (e.detail === 0) setMenu(t);
        }}
      >
        <GripVertical size={17} />
      </button>
    );
  }
  const other = rows.filter((e) => e.track.id !== menu?.id);
  const otherBands = periods(other);
  const fixed = menu?.time || menu?.endDate;
  const controls = (
    <>
      {notice && (
        <div
          role="status"
          className="fixed top-3 left-1/2 z-40 flex max-w-[95vw] -translate-x-1/2 items-center gap-3 rounded-2xl bg-white px-4 py-2 text-sm shadow-lg"
        >
          {notice}
          {retry && (
            <button onClick={() => move(retry.track, retry.target)}>
              Retry
            </button>
          )}
          {conflict && (
            <button onClick={() => location.reload()}>Refresh</button>
          )}
          {!preview && (
            <button
              aria-label="Dismiss move message"
              onClick={() => notify("")}
            >
              ×
            </button>
          )}
        </div>
      )}
      {menu && (
        <dialog
          aria-label={"Move " + menu.title}
          ref={(d) => {
            if (d && !d.open) d.showModal();
          }}
          onCancel={() => {
            setMenu(undefined);
            setDestination("");
          }}
          className="m-auto max-h-[80dvh] w-[min(90vw,380px)] rounded-3xl bg-white p-5 text-sm shadow-xl backdrop:bg-black/20"
        >
          <div className="grid gap-2 [&>button]:min-h-11 [&>button]:rounded-xl [&>button]:bg-neutral-pill">
            <strong className="wrap-anywhere">Move · {menu.title}</strong>
            {menu.planningState !== "wishlist" && (
              <button onClick={() => move(menu, { day: "" })}>
                Move to Wishlist
              </button>
            )}
            {fixed ? (
              <p>Fixed schedule · Edit times to change this plan.</p>
            ) : menu.savedDay ? (
              <button onClick={() => move(menu, { day: menu.savedDay! })}>
                Restore on {menu.savedDay}
              </button>
            ) : (
              <>
                <button onClick={() => move(menu, { day })}>
                  Add to end of {day}
                </button>
                <label>
                  Move to date{" "}
                  <input
                    className="min-h-11"
                    type="date"
                    value={destination || day}
                    onChange={(e) => setDestination(e.target.value)}
                  />
                </label>
                {destination && destination !== day && (
                  <button onClick={() => move(menu, { day: destination })}>
                    Move to {destination}
                  </button>
                )}
                <div className="flex flex-wrap gap-2">
                  {bands.map((band, i) => {
                    const before = other.find(
                      (_, index) => bands.indexOf(otherBands[index]) > i,
                    );
                    return (
                      <button
                        className="glass-pill min-h-11 rounded-full px-3"
                        key={band}
                        onClick={() =>
                          move(menu, {
                            day,
                            band,
                            before: before && eventKey(before),
                          })
                        }
                      >
                        {band}
                      </button>
                    );
                  })}
                </div>
                {other.map((e, index) => (
                  <button
                    key={eventKey(e)}
                    onClick={() =>
                      move(menu, {
                        day,
                        before: eventKey(e),
                        band: otherBands[index],
                      })
                    }
                  >
                    Before {e.track.title}
                  </button>
                ))}
              </>
            )}
            <button
              onClick={() => {
                setDestination("");
                setMenu(undefined);
              }}
            >
              Cancel
            </button>
          </div>
        </dialog>
      )}
    </>
  );
  return {
    handle,
    controls,
    pending: !!preview,
    tracks: preview ?? tracks,
  };
}
