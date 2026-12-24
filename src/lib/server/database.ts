import { serverSetting } from "./environment";
import "server-only";
import { Pool } from "pg";
const state = globalThis as typeof globalThis & { travelPool?: Pool };
export function database() {
  const connectionString = serverSetting("DATABASE_URL");
  if (!connectionString) throw new Error("Database unavailable");
  if (!state.travelPool) {
    const pool = new Pool({
      connectionString,
      max: 4,
      connectionTimeoutMillis: 4000,
      statement_timeout: 5000,
    });
    pool.on("error", () => console.error("Database connection lost"));
    state.travelPool = pool;
  }
  return state.travelPool;
}
