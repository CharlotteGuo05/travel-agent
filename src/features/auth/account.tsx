"use client";
import { useEffect, useState } from "react";
import { Copy, Eye, EyeOff, UserRound } from "lucide-react";
import { Button, Card } from "../../components/ui/primitives";

type AccountState = "checking" | "guest" | "member" | "offline";
export function Account() {
  const [state, setState] = useState<AccountState>("checking");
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
        if (!controller.signal.aborted)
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
  async function submit(action: "create" | "login" | "logout" | "reveal") {
    if (busy) return;
    setBusy(true);
    setMessage("");
    setVisible("");
    const endpoint = {
      create: "users",
      login: "sessions",
      logout: "sessions/current",
      reveal: "me/user-id",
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
        if (response.status === 401) setState("guest");
        setMessage(data.error);
        return;
      }
      setInput("");
      setState(action === "logout" ? "guest" : "member");
      setVisible(data.userId ?? "");
      if (action === "logout") setMessage("Signed out on this device.");
    } catch {
      setMessage("Unable to connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="mx-auto max-w-sm p-6">
      <div className="mb-5 flex items-center gap-3">
        <span className="rounded-full bg-mint p-3 text-accent">
          <UserRound />
        </span>
        <h1 className="text-2xl font-bold">Me</h1>
      </div>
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
      {state === "member" && (
        <div className="grid gap-4">
          <p className="font-semibold">Signed in</p>
          <p className="text-sm text-muted">
            Save your UserID in a password manager. If you lose it and sign out
            everywhere, you won’t be able to recover your account.
          </p>
          <div className="flex items-center gap-2 rounded-xl bg-canvas p-3">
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
          {visible && (
            <Button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(visible);
                  setMessage("UserID copied.");
                } catch {
                  setMessage("Select the UserID above to copy it manually.");
                }
              }}
            >
              <Copy size={16} />
              Copy UserID
            </Button>
          )}
          <Button
            disabled={busy}
            variant="secondary"
            onClick={() => submit("logout")}
          >
            Sign out
          </Button>
        </div>
      )}
      <p role="status" className="mt-3 text-sm text-muted empty:hidden">
        {message}
      </p>
    </Card>
  );
}
