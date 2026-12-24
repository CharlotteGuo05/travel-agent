import type { NextConfig } from "next";

// Only the two browser-facing Maps settings belong in client bundles.
const preview = process.env.VERCEL_ENV === "preview";
const config: NextConfig = {
  env: {
    TRAVEL_MAPS_BROWSER_KEY:
      (preview
        ? process.env.PREVIEW_MAPS_BROWSER_KEY
        : process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY) ?? "",
    TRAVEL_MAP_ID:
      (preview
        ? process.env.PREVIEW_MAP_ID
        : process.env.NEXT_PUBLIC_GOOGLE_MAP_ID) ?? "",
  },
};
export default config;
