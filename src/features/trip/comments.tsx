import { useRef, useState, useSyncExternalStore } from "react";
import { MessageCircle, Check, X, Trash2 } from "lucide-react";
import { BottomSheet } from "../../components/ui/sheet";
import { Button } from "../../components/ui/primitives";
import type { Trip } from "./model";

type Note = {
  id: string;
  deletable: boolean;
  author: string;
  body: string;
  created: string;
};
type Thread = Note & {
  resolution: null | "added" | "resolved";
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

const query = "(min-width: 960px)";
function subscribe(update: () => void) {
  const media = window.matchMedia(query);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}
export function Comments({ trip }: { trip: Trip }) {
  const desktop = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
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
  async function refresh(action?: string, thread?: string, reply?: string) {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      if (action) {
        const key = thread ?? "new";
        const r = await fetch(path, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            thread,
            reply,
            body:
              action === "note" || action === "reply" ? drafts[key] : undefined,
          }),
        });
        if (!r.ok) setError((await r.json()).error);
        else if (
          action === "note" ||
          action === "reply" ||
          action === "delete"
        ) {
          setDrafts((old) => ({ ...old, [key]: "" }));
        }
      }
      const response = await fetch(path, { cache: "no-store" });
      if (!response.ok) {
        setBoard(undefined);
        throw new Error();
      }
      setBoard(await response.json());
    } catch {
      setError("Could not sync. Refresh to check the latest comments.");
    } finally {
      setBusy(false);
    }
  }
  function removeButton(note: Note, thread?: string, hasReplies = false) {
    const label = thread
      ? "Delete reply"
      : hasReplies
        ? "Delete comment and replies"
        : "Delete comment";
    return (
      note.deletable && (
        <button
          type="button"
          aria-label={label}
          title={label}
          disabled={busy}
          className="glass-pill grid size-11 shrink-0 place-items-center rounded-full text-muted hover:text-red-800"
          onClick={() =>
            thread
              ? refresh("deleteReply", thread, note.id)
              : refresh("delete", note.id)
          }
        >
          <Trash2 size={16} />
        </button>
      )
    );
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
          aria-label={key === "new" ? "New comment" : "Reply"}
          placeholder={key === "new" ? "Write a comment…" : "Write a reply"}
          disabled={busy}
          maxLength={4000}
          rows={2}
          className="max-h-[18dvh] min-w-0 flex-1 rounded-xl border border-line p-3 text-base"
          value={value}
          onChange={(e) => setDrafts({ ...drafts, [key]: e.target.value })}
        />
        <Button type="submit" disabled={busy || !value.trim()}>
          {key === "new" ? "Post" : "Reply"}
        </Button>
      </form>
    );
  }
  const opener = useRef<HTMLButtonElement>(null);
  const trigger = (
    <button
      type="button"
      ref={opener}
      onClick={desktop ? () => toggle(!open) : undefined}
      aria-expanded={open}
      aria-label={"Comments" + (count ? ", " + count + " unresolved" : "")}
      className="glass relative grid size-11 place-items-center rounded-full aria-expanded:text-accent"
    >
      <MessageCircle size={18} />
      {!!count && (
        <span className="absolute -top-1 -right-1 rounded-full bg-accent px-1.5 text-xs text-white">
          {count}
        </span>
      )}
    </button>
  );
  function toggle(v: boolean) {
    setOpen(v);
    if (!v && desktop) opener.current?.focus();
    if (v) {
      setResolved(false);
      void refresh();
    }
  }
  const content = (
    <>
      <div className="flex gap-2">
        {["Unresolved", "Resolved"].map((label, i) => (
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
      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        data-comment-list
      >
        {threads?.length === 0 && (
          <p className="my-5 text-sm text-muted">
            {resolved ? "No resolved comments." : "No unresolved comments."}
          </p>
        )}
        {threads?.map((t) => {
          return (
            <article
              key={t.id}
              className="mt-4 border-t border-line py-4 text-sm"
            >
              <div className="mb-2 flex items-center justify-end gap-2">
                <button
                  aria-pressed={resolved}
                  disabled={busy || !t.manage}
                  className="glass-pill inline-flex min-h-11 items-center gap-1 rounded-full bg-neutral-pill px-3 text-xs font-semibold text-muted enabled:hover:ring-1 enabled:hover:ring-accent aria-pressed:bg-mint aria-pressed:text-accent"
                  onClick={() =>
                    refresh(resolved ? "reopen" : "resolved", t.id)
                  }
                >
                  {resolved && <Check size={14} />}
                  {resolved ? "Resolved" : "Unresolved"}
                </button>
                {removeButton(t, undefined, t.replies.length > 0)}
              </div>
              <Message note={t} />
              <details className="mt-3">
                <summary className="cursor-pointer font-semibold">
                  {t.replies.length}{" "}
                  {t.replies.length === 1 ? "reply" : "replies"}
                  {!resolved ? " · Reply" : ""}
                </summary>
                <div className="grid gap-3 border-l-2 border-mint pl-3">
                  {t.replies.map((reply) => (
                    <div
                      key={reply.id}
                      className="flex items-start justify-between gap-2"
                    >
                      <Message note={reply} />
                      {removeButton(reply, t.id)}
                    </div>
                  ))}
                  {!resolved && composer(t.id)}
                </div>
              </details>
              {resolved && (
                <p className="mt-2 text-xs text-muted">
                  Resolved by {t.resolver} ·{" "}
                  {new Date(t.resolved).toLocaleString()}
                </p>
              )}
            </article>
          );
        })}
      </div>
      {!resolved && (
        <div className="shrink-0 border-t border-line bg-transparent">
          {composer("new")}
        </div>
      )}
    </>
  );
  if (!desktop)
    return (
      <BottomSheet
        fill
        title="Comments"
        description="Comments for this trip"
        trigger={trigger}
        open={open}
        onOpenChange={toggle}
      >
        {content}
      </BottomSheet>
    );
  return (
    <>
      {trigger}
      {open && (
        <aside
          onKeyDown={(e) => {
            if (e.key === "Escape") toggle(false);
          }}
          data-comments
          aria-label="Comments"
          className="glass glass-sheet fixed top-0 right-0 bottom-24 z-10 flex flex-col border-l border-line bg-surface px-6 pb-3 text-left"
        >
          <div className="sticky top-0 z-10 mb-3 flex items-center justify-between bg-transparent py-4">
            <h2 className="text-xl font-semibold">Comments</h2>
            <button
              autoFocus
              aria-label="Close"
              className="glass-pill grid size-11 place-items-center rounded-full bg-neutral-pill"
              onClick={() => toggle(false)}
            >
              <X size={18} />
            </button>
          </div>
          {content}
        </aside>
      )}
    </>
  );
}
