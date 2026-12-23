import { afterEach, expect, test, vi } from "vitest";
import { loadMaps } from "../../src/features/map/google";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
function setup() {
  vi.useFakeTimers();
  vi.stubEnv("NEXT_PUBLIC_GOOGLE_MAPS_API_KEY", "test-key");
  const scripts: HTMLScriptElement[] = [];
  const browser = {
    setTimeout,
    tripMapReady: undefined as undefined | (() => void),
  };
  vi.stubGlobal("window", browser);
  vi.stubGlobal("document", {
    createElement: () => ({ remove: vi.fn() }),
    head: { append: (s: HTMLScriptElement) => scripts.push(s) },
  });
  return { browser, scripts };
}
test("a late Maps script survives retries and hot reload without duplicate registration", async () => {
  const { browser, scripts } = setup();
  const first = loadMaps();
  await vi.advanceTimersByTimeAsync(11000);
  vi.resetModules();
  const reloaded = await import("../../src/features/map/google");
  expect(reloaded.loadMaps()).toBe(first);
  expect(scripts).toHaveLength(1);
  const maps = { importLibrary: vi.fn(async () => ({})) };
  Object.assign(browser, { google: { maps } });
  browser.tripMapReady!();
  await expect(first).resolves.toBe(maps);
  expect(maps.importLibrary).toHaveBeenCalledTimes(3);
  expect(browser.tripMapReady).toBeUndefined();
});
test("a failed network request can be replaced on retry", async () => {
  const { scripts } = setup();
  const first = loadMaps();
  scripts[0].onerror!(new Event("error"));
  await expect(first).rejects.toThrow("Maps unavailable");
  expect(scripts[0].remove).toHaveBeenCalledOnce();
  const retry = loadMaps();
  expect(scripts).toHaveLength(2);
  scripts[1].onerror!(new Event("error"));
  await expect(retry).rejects.toThrow("Maps unavailable");
});
