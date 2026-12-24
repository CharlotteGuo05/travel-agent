import { readFileSync, readdirSync } from "node:fs";
import { Client } from "pg";

if (
  process.env.VERCEL_ENV === "production" ||
  process.argv.includes("--check")
) {
  if (process.env.VERCEL_ENV === "production") {
    const origin = process.env.APP_ORIGIN;
    if (
      !origin?.startsWith("https://") ||
      !URL.canParse(origin) ||
      new URL(origin).origin !== origin
    )
      throw Error("Set APP_ORIGIN to the exact HTTPS production origin.");
    if (!/^[a-f0-9]{64}$/i.test(process.env.USER_ID_KEY ?? ""))
      throw Error("Invalid production USER_ID_KEY.");
    for (const name of [
      "NEXT_PUBLIC_GOOGLE_MAPS_API_KEY",
      "GOOGLE_PLACES_API_KEY",
      "AERODATABOX_RAPIDAPI_KEY",
    ]) {
      if (!process.env[name]?.trim())
        console.warn("Integration not configured:", name);
    }
  }
  const latest = readdirSync(
    new URL("../supabase/migrations/", import.meta.url),
  )
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .at(-1);
  if (latest !== "20261223000200_hotel_rest.sql")
    throw Error(
      "Review supabase/release-check.sql and update its migration baseline before deploying.",
    );
  if (!process.env.DATABASE_URL)
    throw Error("Production database configuration missing.");
  const db = new Client({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 8000,
    query_timeout: 12000,
  });
  try {
    await db.connect();
    await db.query("BEGIN READ ONLY");
    await db.query("SET LOCAL statement_timeout = '8s'");
    await db.query(
      readFileSync(
        new URL("../supabase/release-check.sql", import.meta.url),
        "utf8",
      ),
    );
    await db.query("ROLLBACK");
    console.log("Database release checks passed through", latest);
  } catch (error) {
    console.error(
      "Release blocked.",
      error.code === "P0022"
        ? error.message
        : "Could not verify database schema. Check connectivity and permissions.",
    );
    process.exitCode = 1;
  } finally {
    await db.end();
  }
}
