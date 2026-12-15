import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { PlaneTakeoff } from "lucide-react";
import { BottomNavigation } from "../components/ui/navigation";
export const metadata: Metadata = {
  title: "Travel Agent",
  description: "A shared itinerary for trips with friends.",
};
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="mx-auto flex max-w-5xl items-center gap-2 px-gutter py-5 font-bold tracking-tight">
          <PlaneTakeoff className="text-accent" aria-hidden="true" /> Travel
          Agent
        </header>
        <main className="mx-auto max-w-5xl px-gutter pb-[calc(6rem+env(safe-area-inset-bottom))]">
          {children}
        </main>
        <BottomNavigation />
      </body>
    </html>
  );
}
