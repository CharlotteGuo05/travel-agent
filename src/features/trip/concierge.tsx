import { useState } from "react";
import { MessageCircle } from "lucide-react";
import { BottomSheet } from "../../components/ui/sheet";
import { Button } from "../../components/ui/primitives";
import type { Trip } from "./model";

type Note = { author: string; body: string; created: string };
type Thread = Note & {
  id: string;
  resolution: null | "added" | "cancelled";
  resolved: string;
  resolver: string;
  track: string | null;
  manage: boolean;
  replies: Note[];
};
type Board = { editor: boolean; threads: Thread[] };

function Message({ note }: { note: Note }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted">
        <strong className="text-ink">{note.author}</strong> ·{" "}
        {new Date(note.created).toLocaleString()}
      </p>
      <p className="mt-1 whitespace-pre-wrap wrap-anywhere">{note.body}</p>
    </div>
  );
}

export function Concierge({
  trip,
  jump,
}: {
  trip: Trip;
  jump: (day: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [resolved, setResolved] = useState(false);
  const [board, setBoard] = useState<Board>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const path = "/api/trips/" + trip.id + "/discussion";
  const count = board
    ? board.threads.filter((t) => !t.resolution).length
    : trip.openCount;
  const threads = board?.threads.filter((t) => !!t.resolution === resolved);
  async function refresh(action?: string, thread?: string, track?: string) {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      if (action) {
        const key = thread ?? "new";
        const r = await fetch(path, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, thread, track, body: drafts[key] }),
        });
        if (!r.ok) setError((await r.json()).error);
        else {
          setDrafts((old) => ({ ...old, [key]: "" }));
          setResolved(action === "added" || action === "cancelled");
        }
      }
      const response = await fetch(path, { cache: "no-store" });
      if (!response.ok) {
        setBoard(undefined);
        throw new Error();
      }
      setBoard(await response.json());
    } catch {
      setError("Could not sync. Refresh to check the latest notes.");
    } finally {
      setBusy(false);
    }
  }
  function composer(key: string) {
    const value = drafts[key] ?? "";
    return (
      <form
        className="mt-3 flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void refresh(
            key === "new" ? "note" : "reply",
            key === "new" ? undefined : key,
          );
        }}
      >
        <textarea
          aria-label={key === "new" ? "New Note" : "Reply"}
          placeholder={
            key === "new" ? "Where would you like to go?" : "Write a reply"
          }
          disabled={busy}
          maxLength={4000}
          rows={2}
          className="min-w-0 flex-1 rounded-xl border border-line p-3 text-base"
          value={value}
          onChange={(e) => setDrafts({ ...drafts, [key]: e.target.value })}
        />
        <Button type="submit" disabled={busy || !value.trim()}>
          {key === "new" ? "Post" : "Reply"}
        </Button>
      </form>
    );
  }
  return (
    <BottomSheet
      title="Concierge"
      description="Notes and replies for the whole trip."
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (v) {
          setResolved(false);
          void refresh();
        }
      }}
      trigger={
        <button
          aria-label={"Concierge" + (count ? ", " + count + " open" : "")}
          className="relative grid size-10 place-items-center rounded-full bg-canvas"
        >
          <MessageCircle size={18} />
          {!!count && (
            <span className="absolute -top-1 -right-1 rounded-full bg-accent px-1.5 text-xs text-white">
              {count}
            </span>
          )}
        </button>
      }
    >
      <div className="flex gap-2">
        {["Open", "Resolved"].map((label, i) => (
          <Button
            key={label}
            aria-pressed={resolved === !!i}
            variant={resolved === !!i ? "primary" : "secondary"}
            onClick={() => setResolved(!!i)}
          >
            {label}
          </Button>
        ))}
      </div>
      {error && (
        <p role="alert">
          {error} <button onClick={() => refresh()}>Refresh</button>
        </p>
      )}
      {busy && <p role="status">Syncing…</p>}
      {!resolved && composer("new")}
      {threads?.length === 0 && (
        <p className="my-5 text-sm text-muted">
          {resolved ? "No resolved notes." : "No open notes yet."}
        </p>
      )}
      {threads?.map((t) => {
        const track = trip.tracks?.find((x) => x.id === t.track);
        return (
          <article
            key={t.id}
            className="mt-4 border-t border-line py-4 text-sm"
          >
            <Message note={t} />
            <details className="mt-3">
              <summary className="cursor-pointer font-semibold">
                {t.replies.length}{" "}
                {t.replies.length === 1 ? "reply" : "replies"}
                {!resolved ? " · Reply" : ""}
              </summary>
              <div className="grid gap-3 border-l-2 border-mint pl-3">
                {t.replies.map((reply, i) => (
                  <Message note={reply} key={i} />
                ))}
                {!resolved && composer(t.id)}
              </div>
            </details>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              {resolved ? (
                <>
                  <p>
                    {t.resolution === "added" ? "Added to Trip" : "Cancelled"} ·{" "}
                    {t.resolver} · {new Date(t.resolved).toLocaleString()}
                  </p>
                  {t.resolution === "added" &&
                    (track ? (
                      <button
                        className="underline"
                        onClick={() => {
                          setOpen(false);
                          jump(track.date);
                          setTimeout(
                            () =>
                              document
                                .getElementById(track.id)
                                ?.scrollIntoView({ block: "center" }),
                            100,
                          );
                        }}
                      >
                        {track.title}
                      </button>
                    ) : (
                      "Linked Trip Track deleted"
                    ))}
                  {t.manage && (
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => refresh("reopen", t.id)}
                    >
                      Reopen
                    </Button>
                  )}
                </>
              ) : (
                <>
                  {board?.editor && !!trip.tracks?.length && (
                    <select
                      className="max-w-full rounded-lg border border-line p-2"
                      aria-label="Added to Trip"
                      disabled={busy}
                      value=""
                      onChange={(e) => refresh("added", t.id, e.target.value)}
                    >
                      <option value="" disabled>
                        Added to Trip…
                      </option>
                      {trip.tracks.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.date} · {x.title}
                        </option>
                      ))}
                    </select>
                  )}
                  {t.manage && (
                    <button
                      className="min-h-10 text-muted underline"
                      disabled={busy}
                      onClick={() => {
                        if (
                          window.confirm(
                            "Resolve as cancelled? All replies will be kept.",
                          )
                        )
                          void refresh("cancelled", t.id);
                      }}
                    >
                      Resolve as cancelled
                    </button>
                  )}
                </>
              )}
            </div>
          </article>
        );
      })}
    </BottomSheet>
  );
}
