"use client";

import { useEffect, useState } from "react";
import { Luggage, PlaneTakeoff } from "lucide-react";
import { BottomNavigation } from "../components/ui/navigation";
import { Button } from "../components/ui/primitives";
import { Account } from "../features/auth/account";

function TripList({ openAccount }: { openAccount: () => void }) {
  const [guest, setGuest] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    // Restore the session on entry. Only offer sign-in for confirmed guests.
    fetch("/api/me", { cache: "no-store", signal: controller.signal })
      .then((response) => setGuest(response.status === 401))
      .catch(() => {});
    return () => controller.abort();
  }, []);

  return (
    <section aria-labelledby="trips">
      <h1 id="trips" className="text-2xl font-bold tracking-tight">
        Upcoming Trips
      </h1>
      <div className="flex min-h-[50svh] flex-col items-center justify-center gap-4 text-center">
        <span className="rounded-full bg-mint p-5 text-accent">
          <Luggage size={34} aria-hidden="true" />
        </span>
        <p className="text-muted">Your trips will appear here.</p>
        {guest && <Button onClick={openAccount}>Sign in</Button>}
      </div>
    </section>
  );
}

export default function Home() {
  const [tab, setTab] = useState<"Trip" | "Me">("Trip");
  return (
    <>
      <header className="mx-auto flex max-w-5xl items-center gap-2 px-gutter py-5 font-bold tracking-tight">
        <PlaneTakeoff className="text-accent" aria-hidden="true" /> Travel Agent
      </header>
      <main className="mx-auto max-w-5xl px-gutter pb-[calc(6rem+env(safe-area-inset-bottom))]">
        {tab === "Trip" ? (
          <TripList openAccount={() => setTab("Me")} />
        ) : (
          <Account />
        )}
      </main>
      <BottomNavigation active={tab} onSelect={setTab} />
    </>
  );
}
