"use client";
import { InstallHelp } from "../../components/ui/web-app";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Copy, Eye, EyeOff, LockKeyhole } from "lucide-react";
import { Button, Card } from "../../components/ui/primitives";

import { ProfileCard } from "../me/profile-card";
import { MyTrips } from "../me/my-trips";
import type { Profile } from "../me/profile";
type AccountState = "checking" | "guest" | "member" | "offline";
export function Account({
  resume = false,
  join,
}: {
  resume?: boolean;
  join?: ReactNode;
}) {
  const router = useRouter();
  const [state, setState] = useState<AccountState>("checking");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [input, setInput] = useState("");
  const [visible, setVisible] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    async function restore() {
      try {
        const response = await fetch("/api/me", {
          cache: "no-store",
          signal: controller.signal,
        });
        const data = response.ok ? await response.json() : null;
        if (controller.signal.aborted) return;
        setProfile(data);
        setState(
          response.ok
            ? "member"
            : response.status === 401
              ? "guest"
              : "offline",
        );
      } catch {
        if (!controller.signal.aborted) setState("offline");
      }
    }
    void restore();
    return () => controller.abort();
  }, []);
  function reset() {
    setProfile(null);
    setVisible("");
    setState("guest");
    setMessage("");
  }
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setMessage("UserID copied.");
    } catch {
      setVisible(value);
      setMessage("Select the UserID above to copy it manually.");
    }
  }
  async function submit(
    action: "create" | "login" | "logout" | "reveal" | "copy",
  ) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    setVisible("");
    const endpoint = {
      create: "users",
      login: "sessions",
      logout: "sessions/current",
      reveal: "me/user-id",
      copy: "me/user-id",
    }[action];
    try {
      const response = await fetch("/api/" + endpoint, {
        method: action === "logout" ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body:
          action === "login" ? JSON.stringify({ userId: input }) : undefined,
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 401) reset();
        setMessage(data.error);
        return;
      }
      if (resume && action === "login") router.replace("/trips/new");
      setInput("");
      setState(action === "logout" ? "guest" : "member");
      if (action === "create" || action === "login")
        setProfile({ displayName: data.displayName, avatar: data.avatar });
      if (action === "logout") reset();
      if (action === "copy") await copy(data.userId);
      else setVisible(data.userId ?? "");
      if (action === "logout") setMessage("Signed out on this device.");
    } catch {
      setMessage("Unable to connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mx-auto grid max-w-md gap-4">
      <h1 className="text-[28px] leading-[34px] font-semibold tracking-tight">
        {join ? "Your account" : "Me"}
      </h1>
      <Card className="p-5">
        {state === "checking" && <p>Checking session…</p>}
        {state === "offline" && (
          <>
            <p>Account service unavailable.</p>
            <Button className="mt-4" onClick={() => location.reload()}>
              Retry
            </Button>
          </>
        )}
        {state === "guest" && (
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void submit("login");
            }}
          >
            <label className="grid gap-2 text-sm font-semibold">
              UserID
              <input
                type="password"
                autoComplete="current-password"
                required
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Paste your private UserID"
                className="min-w-0 rounded-xl border border-line p-3 text-base font-normal"
              />
            </label>
            <Button type="submit" disabled={busy || !input.trim()}>
              Sign in
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => submit("create")}
            >
              Create UserID
            </Button>
            <p className="text-sm text-muted">
              No email or password needed. Keep your UserID private. Anyone with
              it can sign in.
            </p>
          </form>
        )}
        {state === "member" && profile && (
          <div className="grid gap-3">
            {join && (
              <>
                <p className="wrap-anywhere">Join as {profile.displayName}</p>
                {visible && (
                  <p className="text-sm text-muted">
                    Your account is ready. Copy your private UserID from Me
                    after joining.
                  </p>
                )}
                {join}
              </>
            )}
            {!join && (
              <>
                <ProfileCard
                  profile={profile}
                  onExpired={reset}
                  onSave={(p) => {
                    setProfile(p);
                    setVisible("");
                    setMessage("Profile saved.");
                  }}
                />
                <h2 className="flex items-center gap-2 font-semibold">
                  <LockKeyhole size={16} />
                  Private UserID
                </h2>
                <p className="text-sm text-muted">
                  Keep this in a password manager. Lost UserIDs can’t be
                  recovered after signing out everywhere.
                </p>
                <div className="flex items-center gap-2 glass-pill rounded-xl bg-neutral-pill px-3 py-1">
                  <code className="min-w-0 flex-1 select-all text-sm wrap-anywhere">
                    {visible || "••••••••••••"}
                  </code>
                  <Button
                    variant="icon"
                    aria-label={visible ? "Hide UserID" : "Show UserID"}
                    disabled={busy}
                    onClick={() => {
                      setMessage("");
                      if (visible) setVisible("");
                      else void submit("reveal");
                    }}
                  >
                    {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                  </Button>
                </div>
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => (visible ? copy(visible) : submit("copy"))}
                >
                  <Copy size={16} />
                  Copy UserID
                </Button>
              </>
            )}
          </div>
        )}
        <p role="status" className="mt-3 text-sm text-muted empty:hidden">
          {message}
        </p>
      </Card>
      {state === "member" && (
        <>
          {resume && (
            <Button asChild>
              <Link href="/trips/new">Continue to Create Trip</Link>
            </Button>
          )}
          {!join && <MyTrips />}
          <Button
            disabled={busy}
            variant="secondary"
            onClick={() => submit("logout")}
          >
            Sign out
          </Button>
        </>
      )}
      {!join && <InstallHelp />}
    </div>
  );
}
