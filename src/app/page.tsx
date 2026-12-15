"use client";

import { useEffect, useState } from "react";
import { Luggage } from "lucide-react";
import Link from "next/link";
import { Button } from "../components/ui/primitives";

export default function Home() {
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
        {guest && (
          <Button asChild>
            <Link href="/me">Sign in</Link>
          </Button>
        )}
      </div>
    </section>
  );
}
