import { afterEach, expect, test, vi } from "vitest";
import { serverSetting } from "../../src/lib/server/environment";
vi.mock("server-only", () => ({}));
afterEach(() => {
  vi.unstubAllEnvs();
});
test("preview never falls back to shared database or provider credentials", () => {
  vi.stubEnv("VERCEL_ENV", "preview");
  for (const name of [
    "DATABASE_URL",
    "USER_ID_KEY",
    "GOOGLE_PLACES_API_KEY",
    "GOOGLE_ROUTES_API_KEY",
    "GOOGLE_WEATHER_API_KEY",
    "AERODATABOX_RAPIDAPI_KEY",
  ] as const) {
    vi.stubEnv(name, "shared").stubEnv("PREVIEW_" + name, undefined);
    expect(serverSetting(name)).toBeUndefined();
    vi.stubEnv("PREVIEW_" + name, "shared");
    expect(() => serverSetting(name)).toThrow(/distinct/);
    vi.stubEnv("PREVIEW_" + name, "isolated");
    expect(serverSetting(name)).toBe("isolated");
  }
});
test("preview uses a stable HTTPS branch origin, never a request header", () => {
  vi.stubEnv("VERCEL_ENV", "preview")
    .stubEnv("VERCEL_BRANCH_URL", "branch.example")
    .stubEnv("PREVIEW_APP_ORIGIN", undefined);
  expect(serverSetting("APP_ORIGIN")).toBe("https://branch.example");
  vi.stubEnv("PREVIEW_APP_ORIGIN", "https://preview.example");
  expect(serverSetting("APP_ORIGIN")).toBe("https://preview.example");
  vi.stubEnv("PREVIEW_APP_ORIGIN", "http://localhost:3000");
  expect(() => serverSetting("APP_ORIGIN")).toThrow();
});
test("production retains its existing settings", () => {
  vi.stubEnv("VERCEL_ENV", "production")
    .stubEnv("DATABASE_URL", "existing")
    .stubEnv("PREVIEW_DATABASE_URL", "isolated");
  expect(serverSetting("DATABASE_URL")).toBe("existing");
});
