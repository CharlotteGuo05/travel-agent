"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Download, Share, EllipsisVertical } from "lucide-react";
import { Button } from "./primitives";
import { BottomSheet } from "./sheet";

interface InstallEvent extends Event {
  prompt(): Promise<unknown>;
}
const AppContext = createContext<{
  standalone: boolean;
  installed: boolean;
  install?: () => Promise<void>;
}>({ standalone: false, installed: false });

export function WebApp({ children }: { children: ReactNode }) {
  const [standalone, setStandalone] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [prompt, setPrompt] = useState<InstallEvent>();
  const [offline, setOffline] = useState(false);
  const [checking, setChecking] = useState(false);
  async function retry() {
    setChecking(true);
    try {
      const response = await fetch("/api/me", {
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      setOffline(!response.ok && response.status !== 401);
    } catch {
      setOffline(true);
    } finally {
      setChecking(false);
    }
  }
  useEffect(() => {
    const display = matchMedia("(display-mode: standalone)");
    const mode = () =>
      setStandalone(
        display.matches ||
          ("standalone" in navigator && navigator.standalone === true),
      );
    const capture = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallEvent);
    };
    const done = () => {
      setInstalled(true);
      setPrompt(undefined);
    };
    const network = () => setOffline(!navigator.onLine);
    function hide(event: PageTransitionEvent) {
      if (event.persisted) document.body.hidden = true;
    }
    function restore(event: PageTransitionEvent) {
      if (event.persisted) location.reload();
    }
    mode();
    network();
    display.addEventListener("change", mode);
    window.addEventListener("beforeinstallprompt", capture);
    window.addEventListener("appinstalled", done);
    window.addEventListener("online", network);
    window.addEventListener("offline", network);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", restore);
    return () => {
      display.removeEventListener("change", mode);
      window.removeEventListener("beforeinstallprompt", capture);
      window.removeEventListener("appinstalled", done);
      window.removeEventListener("online", network);
      window.removeEventListener("offline", network);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", restore);
    };
  }, []);
  async function install() {
    setPrompt(undefined);
    try {
      await prompt?.prompt();
    } catch {
      /* The browser menu remains available. */
    }
  }
  return (
    <AppContext.Provider
      value={{ standalone, installed, install: prompt ? install : undefined }}
    >
      {offline && (
        <div
          role="alert"
          className="fixed inset-x-3 top-[max(12px,env(safe-area-inset-top))] z-[100] mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl bg-ink px-4 py-2 text-sm text-white shadow-lg"
        >
          You’re offline. Reconnect and retry unsaved changes.
          <button
            className="min-h-11 font-semibold underline"
            disabled={checking}
            onClick={retry}
          >
            {checking ? "Checking…" : "Retry"}
          </button>
        </div>
      )}
      {children}
    </AppContext.Provider>
  );
}
export function GuestHint() {
  const { standalone } = useContext(AppContext);
  return (
    <p className="text-center text-muted">
      {standalone
        ? "Sign in with your existing UserID to see your trips."
        : "Your trips will appear here."}
    </p>
  );
}
export function InstallHelp() {
  const { standalone, installed, install } = useContext(AppContext);
  const [open, setOpen] = useState(false);
  if (standalone || installed) return null;
  return (
    <section className="grid gap-2">
      <h2 className="px-1 text-lg font-semibold">Help</h2>
      <BottomSheet
        open={open}
        onOpenChange={setOpen}
        title="Add to Home Screen"
        description="Open Travel Agent in its own window. An internet connection is required."
        trigger={
          <Button variant="secondary" className="justify-start">
            <Download size={18} />
            Add to Home Screen
          </Button>
        }
      >
        <div className="grid gap-5 text-sm leading-relaxed">
          {install && <Button onClick={install}>Install Travel Agent</Button>}
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold">
              <Share size={17} />
              iPhone · Safari
            </h3>
            Tap Share, then Add to Home Screen. Turn on Open as Web App if
            shown, then tap Add.
          </div>
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold">
              <EllipsisVertical size={17} />
              Android · Chrome
            </h3>
            Open the browser menu, choose Add to Home screen, then Install.
          </div>
          <p className="text-muted">
            Keep your UserID handy. You may need to sign in again when you first
            open the app.
          </p>
        </div>
      </BottomSheet>
    </section>
  );
}
