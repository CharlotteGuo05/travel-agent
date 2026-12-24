import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    scope: "/",
    start_url: "/trips",
    display: "standalone",
    name: "Travel Agent",
    short_name: "Travel Agent",
    description: "Plan trips with friends and keep your itinerary together.",
    background_color: "#ffffff",
    theme_color: "#B9DFFF",
    icons: [
      { src: "/icons/travel-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/travel-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/maskable.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
