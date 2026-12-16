"use client";
import { useEffect, useState } from "react";
import { Account } from "../auth/account";
import { Button, Card } from "../../components/ui/primitives";
type Invitation = {
  city: string;
  startDate: string;
  endDate: string;
  role: "viewer" | "editor";
};
export function JoinTrip({ token }: { token: string }) {
  const [invite, set] = useState<Invitation>();
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await fetch(
          "/api/invitations/" + encodeURIComponent(token),
          {
            credentials: "omit",
            cache: "no-store",
            referrerPolicy: "no-referrer",
          },
        );
        const data = await response.json();
        if (active) {
          if (response.ok) set(data);
          else
            fail(
              response.status === 404
                ? "Link expired."
                : "Invitation unavailable.",
            );
        }
      } catch {
        if (active) fail("Invitation unavailable.");
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [token]);
  async function join() {
    wait(true);
    fail("");
    try {
      const response = await fetch("/api/invitations/redeem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
        referrerPolicy: "no-referrer",
      });
      const data = await response.json();
      if (response.ok) {
        location.replace("/trips/" + data.id);
        return;
      }
      if (response.status === 404) set(undefined);
      fail(data.error || "Invitation unavailable.");
    } catch {
      fail("Could not join. Try again.");
    } finally {
      wait(false);
    }
  }
  if (!invite) return <p role="status">{error || "Checking invitation…"}</p>;
  return (
    <section className="mx-auto grid max-w-md gap-5">
      <Card className="grid gap-2">
        <p className="text-sm text-accent">
          Trip invitation · {invite.role === "viewer" ? "Viewer" : "Editor"}
        </p>
        <h1 className="text-[28px] wrap-anywhere">{invite.city}</h1>
        <p className="text-sm text-muted">
          {invite.startDate} – {invite.endDate}
        </p>
        <p className="text-sm">
          {invite.role === "viewer"
            ? "View the itinerary, see shared bookings and comment."
            : "View shared bookings, comment and manage Trip Tracks."}
        </p>
      </Card>
      <Account
        join={
          <>
            <Button disabled={busy} onClick={join}>
              {busy ? "Joining…" : "Join Trip"}
            </Button>
            {error && <p role="alert">{error}</p>}
          </>
        }
      />
    </section>
  );
}
