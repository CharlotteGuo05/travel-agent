import { WebApp } from "../components/ui/web-app";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { PlaneTakeoff } from "lucide-react";
import { BottomNavigation } from "../components/ui/navigation";
export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: "#B9DFFF",
  interactiveWidget: "resizes-content",
};
export const metadata: Metadata = {
  title: "Travel Agent",
  icons: { apple: "/icons/apple.png", icon: "/icons/travel-192.png" },
  appleWebApp: {
    capable: true,
    title: "Travel Agent",
    statusBarStyle: "default",
  },
  description: "A shared itinerary for trips with friends.",
};
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <WebApp>
          <header className="mx-auto flex max-w-5xl items-center gap-2 px-gutter py-5 font-bold tracking-tight">
            <PlaneTakeoff className="text-accent" aria-hidden="true" /> Travel
            Agent
          </header>
          <main className="mx-auto max-w-5xl px-gutter pb-[calc(6rem+env(safe-area-inset-bottom))]">
            {children}
          </main>
          <BottomNavigation />
        </WebApp>
      </body>
    </html>
  );
}
