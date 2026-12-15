"use client";
import { cityNames, countryNames } from "../trip/places";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Luggage, Users } from "lucide-react";
import { Button, Card } from "../../components/ui/primitives";
import type { TripSummary } from "./profile";

export function MyTrips() {
  const [trips, setTrips] = useState<TripSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/me/trips", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!controller.signal.aborted) setTrips(data.trips);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt]);
  return (
    <section aria-labelledby="my-trips">
      <h2 id="my-trips" className="mb-3 text-xl font-bold">
        My Trips
      </h2>
      <Card className="divide-y divide-line px-5 py-0">
        {failed ? (
          <div className="py-4">
            Couldn’t load trips.{" "}
            <Button
              variant="secondary"
              onClick={() => {
                setFailed(false);
                retry(attempt + 1);
              }}
            >
              Retry
            </Button>
          </div>
        ) : !trips ? (
          <p className="py-4">Loading trips…</p>
        ) : (
          [true, false].map((owned) => {
            const Icon = owned ? Luggage : Users;
            const items = trips.filter((t) => t.owned === owned);
            return (
              <section className="py-3" key={String(owned)}>
                <h3 className="flex items-center gap-2 font-semibold">
                  <Icon size={18} className="text-accent" />
                  {owned ? "Created by me" : "Shared with me"}
                  <span className="ml-auto text-sm text-muted">
                    {items.length}
                  </span>
                </h3>
                {items.length === 0 ? (
                  <p className="mt-1 pl-6.5 text-sm text-muted">
                    {owned ? "No trips created yet." : "No trips shared yet."}
                  </p>
                ) : (
                  <ul>
                    {items.map((t) => (
                      <li key={t.id} className="mt-3 pl-6.5 wrap-anywhere">
                        <Link
                          className="block hover:underline"
                          href={`/trips/${t.id}?from=me`}
                        >
                          {[cityNames(t), countryNames(t)]
                            .filter(Boolean)
                            .join(", ")}
                          <p className="text-label text-muted">
                            {t.startDate} – {t.endDate}
                          </p>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })
        )}
      </Card>
    </section>
  );
}
