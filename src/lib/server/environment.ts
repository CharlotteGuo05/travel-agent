import "server-only";

type Setting =
  | "APP_ORIGIN"
  | "DATABASE_URL"
  | "USER_ID_KEY"
  | "GOOGLE_PLACES_API_KEY"
  | "GOOGLE_ROUTES_API_KEY"
  | "GOOGLE_WEATHER_API_KEY"
  | "AERODATABOX_RAPIDAPI_KEY";

// A shared Vercel variable must never silently connect Preview to production.
export function serverSetting(name: Setting) {
  if (process.env.VERCEL_ENV !== "preview") return process.env[name];
  const value = process.env["PREVIEW_" + name]?.trim();
  if (name === "APP_ORIGIN") {
    const branch = process.env.VERCEL_BRANCH_URL;
    const origin = value || (branch && "https://" + branch);
    if (
      !origin ||
      !origin.startsWith("https://") ||
      new URL(origin).origin !== origin
    )
      throw Error("Invalid preview origin");
    return origin;
  }
  if (value && value === process.env[name])
    throw Error("Preview requires distinct credentials");
  return value;
}
