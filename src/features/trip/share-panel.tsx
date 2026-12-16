"use client";
import { useState } from "react";
import { Share2, Users } from "lucide-react";
import { BottomSheet } from "../../components/ui/sheet";
import { Button } from "../../components/ui/primitives";
type Role = "viewer" | "editor";
type People = { handle: string; role: Role; name: string };
type Access = {
  members: People[];
  links: { handle: string; role: Role; created: string }[];
};
function Roles({
  value,
  change,
  label,
  disabled,
}: {
  value: Role;
  change: (r: Role) => void;
  label: string;
  disabled: boolean;
}) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-2 gap-2">
      {(["viewer", "editor"] as const).map((role) => (
        <button
          type="button"
          key={role}
          disabled={disabled}
          className="glass-pill min-h-11 rounded-full text-sm capitalize"
          aria-pressed={value === role}
          onClick={() => {
            if (value !== role) change(role);
          }}
        >
          {role === "viewer" ? "Viewer" : "Editor"}
        </button>
      ))}
    </div>
  );
}
export function SharePanel({
  tripId,
  refresh,
}: {
  tripId: string;
  refresh: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [fallback, setFallback] = useState("");
  const [status, setStatus] = useState("");
  const [busy, wait] = useState(false);
  const [access, setAccess] = useState<Access>();

  const [message, notify] = useState("");
  const [changed, mark] = useState(false);
  const base = "/api/trips/" + tripId + "/";
  async function share() {
    if (busy) return;
    wait(true);
    setStatus("");
    setFallback("");
    try {
      const response = await fetch(base + "invitations", { method: "POST" });
      if (!response.ok) throw Error();
      const url = location.origin + (await response.json()).path;
      try {
        await navigator.clipboard.writeText(url);
        setStatus("Editor invite copied. One use only.");
      } catch {
        setFallback(url);
        setStatus("Copy this one-time editor invite.");
      }
    } catch {
      setStatus("Could not create invite. Try again.");
    } finally {
      wait(false);
    }
  }
  async function run(path = "", method = "GET", choice?: Role) {
    if (busy) return;
    wait(true);
    notify("");
    try {
      if (path) {
        const response = await fetch(base + path, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: choice }),
        });
        if (!response.ok) throw Error();
        if (path.startsWith("members/")) mark(true);
      }
      const response = await fetch(base + "members", { cache: "no-store" });
      if (!response.ok) throw Error();
      setAccess(await response.json());
    } catch {
      notify("Could not refresh access. Close and reopen Members to check.");
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <Button variant="secondary" disabled={busy} onClick={share}>
        <Share2 size={16} /> Share
      </Button>
      {status && (
        <p role="status" className="text-xs text-muted">
          {status}
        </p>
      )}
      {fallback && (
        <input
          readOnly
          aria-label="Invite link"
          value={fallback}
          onFocus={(e) => e.target.select()}
          onClick={(e) => e.currentTarget.select()}
          className="min-w-0 w-full rounded-xl border border-line px-3"
        />
      )}
      <BottomSheet
        open={open}
        title="Members"
        description="Manage travelers and unused invitations."
        trigger={
          <Button variant="secondary" disabled={busy}>
            <Users size={16} /> Members
          </Button>
        }
        onOpenChange={(next) => {
          if (busy) return;
          setOpen(next);
          if (next) {
            setAccess(undefined);
            setStatus("");
            setFallback("");
            void run();
          } else if (changed) refresh();
        }}
      >
        <div className="grid min-w-0 gap-5 text-sm">
          {message && (
            <p role="status" className="wrap-anywhere">
              {message}
            </p>
          )}
          {busy && <p role="status">Loading…</p>}
          {access && !access.members.length && !access.links.length && (
            <p>No other members or pending invitations.</p>
          )}
          {!!access?.members.length && (
            <section className="grid gap-3 border-t border-line pt-4">
              <h3 className="text-lg">Trip members</h3>
              {access.members.map((person) => (
                <div key={person.handle}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="wrap-anywhere">{person.name}</span>
                    <button
                      type="button"
                      className="min-h-11 text-red-800"
                      disabled={busy}
                      onClick={() => run("members/" + person.handle, "DELETE")}
                    >
                      Remove
                    </button>
                  </div>
                  <Roles
                    label={"Role for " + person.name}
                    value={person.role}
                    change={(v) => run("members/" + person.handle, "PATCH", v)}
                    disabled={busy}
                  />
                </div>
              ))}
            </section>
          )}
          {!!access?.links.length && (
            <section className="grid gap-2 border-t border-line pt-4">
              <h3 className="text-lg">Pending invitations</h3>
              {access.links.map((l) => (
                <div
                  key={l.handle}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="capitalize">
                    {l.role + " invite"}
                    <time className="block text-xs text-muted">
                      {new Date(l.created).toLocaleString()}
                    </time>
                  </span>
                  <button
                    type="button"
                    className="min-h-11 text-red-800"
                    disabled={busy}
                    onClick={() => run("invitations/" + l.handle, "DELETE")}
                  >
                    Revoke
                  </button>
                </div>
              ))}
            </section>
          )}
        </div>
      </BottomSheet>
    </>
  );
}
