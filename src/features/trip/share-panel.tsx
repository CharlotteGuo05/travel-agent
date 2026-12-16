"use client";
import { useState } from "react";
import { Copy, Share2 } from "lucide-react";
import { BottomSheet } from "../../components/ui/sheet";
import { Button } from "../../components/ui/primitives";
import { SharedSchedule } from "./shared-trip";
import type { PublicTrip } from "./shared-rows";

type Role = "viewer" | "editor";
type People = { handle: string; role: Role; name: string };
type Access = {
  members: People[];
  links: { handle: string; role: Role | "view"; created: string }[];
};
type Created = {
  path: string;
  handle: string;
  role: Role | "view";
  preview?: PublicTrip;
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
  const [role, select] = useState<Role>("viewer");
  const [busy, wait] = useState(false);
  const [access, setAccess] = useState<Access>();
  const [created, setCreated] = useState<Created>();
  const [message, notify] = useState("");
  const [changed, mark] = useState(false);
  const base = "/api/trips/" + tripId + "/";
  const url = created ? location.origin + created.path : "";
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
        const data = await response.json();
        if (!response.ok) throw Error();
        if (method === "POST") {
          const item: Created = { ...data, role: choice ?? "view" };
          if (!choice) {
            const preview = await fetch("/api" + item.path, {
              cache: "no-store",
              credentials: "omit",
            });
            if (!preview.ok) throw Error();
            item.preview = await preview.json();
          }
          setCreated(item);
        } else {
          if (path.endsWith("/" + created?.handle)) setCreated(undefined);
          if (path.startsWith("members/")) mark(true);
        }
      }
      const response = await fetch(base + "members", { cache: "no-store" });
      if (!response.ok) throw Error();
      setAccess(await response.json());
    } catch {
      notify("Could not refresh access. Close and reopen Share to check.");
    } finally {
      wait(false);
    }
  }
  return (
    <BottomSheet
      open={open}
      title="Share"
      description="View links are public. Invitations add one signed-in traveler."
      trigger={
        <Button variant="secondary">
          <Share2 size={16} />
          Share
        </Button>
      }
      onOpenChange={(next) => {
        if (busy) return;
        setOpen(next);
        if (next) {
          setAccess(undefined);
          setCreated(undefined);
          select("viewer");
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
        {created ? (
          <div className="grid min-w-0 gap-3">
            {created.preview ? (
              <>
                <p className="text-muted">
                  Public preview · Check titles and locations before sharing.
                  Notes, comments, attachments and booking details stay private.
                </p>
                <SharedSchedule trip={created.preview} />
              </>
            ) : (
              <p>One-time {created.role} invitation · Send privately.</p>
            )}
            <input
              className="min-h-11 w-full min-w-0 rounded-xl border border-line px-3"
              aria-label="Share URL"
              readOnly
              value={url}
              onFocus={(e) => e.target.select()}
            />
            <Button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url);
                  notify("Link copied.");
                } catch {
                  notify("Select the link to copy it manually.");
                }
              }}
            >
              <Copy size={16} />
              Copy link
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => {
                setCreated(undefined);
                notify("");
              }}
            >
              Back to sharing
            </Button>
          </div>
        ) : (
          <>
            <section className="grid gap-2">
              <h3 className="text-lg">Public view</h3>
              <p className="text-muted">
                Anyone with the link can see dates, stops and locations.
              </p>
              <Button disabled={busy} onClick={() => run("shares", "POST")}>
                Create view link
              </Button>
            </section>
            <section className="grid gap-3 border-t border-line pt-4">
              <h3 className="text-lg">Invite a traveler</h3>
              <Roles
                label="Invitation role"
                value={role}
                change={select}
                disabled={busy}
              />
              <p className="text-muted">
                {role === "viewer"
                  ? "Can view shared bookings and comment."
                  : "Can also add, edit and delete Trip Tracks."}
              </p>
              <Button
                disabled={busy}
                onClick={() => run("invitations", "POST", role)}
              >
                Create invite link
              </Button>
            </section>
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
                        onClick={() =>
                          run("members/" + person.handle, "DELETE")
                        }
                      >
                        Remove
                      </button>
                    </div>
                    <Roles
                      label={"Role for " + person.name}
                      value={person.role}
                      change={(v) =>
                        run("members/" + person.handle, "PATCH", v)
                      }
                      disabled={busy}
                    />
                  </div>
                ))}
              </section>
            )}
            {!!access?.links.length && (
              <section className="grid gap-2 border-t border-line pt-4">
                <h3 className="text-lg">Active links</h3>
                <p className="text-xs text-muted">
                  Copy new links before leaving their preview. Saved links can
                  only be revoked.
                </p>
                {access.links.map((l) => (
                  <div
                    key={l.handle}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="capitalize">
                      {l.role === "view" ? "View link" : l.role + " invite"}
                      <time className="block text-xs text-muted">
                        {new Date(l.created).toLocaleString()}
                      </time>
                    </span>
                    <button
                      type="button"
                      className="min-h-11 text-red-800"
                      disabled={busy}
                      onClick={() =>
                        run(
                          (l.role === "view" ? "shares/" : "invitations/") +
                            l.handle,
                          "DELETE",
                        )
                      }
                    >
                      Revoke
                    </button>
                  </div>
                ))}
              </section>
            )}
          </>
        )}
      </div>
    </BottomSheet>
  );
}
