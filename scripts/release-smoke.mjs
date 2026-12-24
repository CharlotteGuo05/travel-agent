// Read-only. No cookies, real account data or invitation tokens.
import assert from "node:assert/strict";
const origin = process.argv[2] ?? "https://travel-agent-virid-theta.vercel.app";
const url = new URL(origin);
assert.equal(
  url.origin,
  origin,
  "Pass an origin without a path or credentials",
);
assert.ok(
  url.protocol === "https:" ||
    ["localhost", "127.0.0.1"].includes(url.hostname),
);

async function read(path, status, type) {
  const response = await fetch(origin + path, {
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    cache: "no-store",
  });
  assert.equal(response.status, status, path);
  assert.ok(response.headers.get("content-type")?.includes(type), path);
  if (status === 401)
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
  console.log(status, path);
  return response;
}
for (const path of ["/trips", "/me"]) {
  const html = await (await read(path, 200, "text/html")).text();
  assert.ok(
    html.includes("/manifest.webmanifest") && html.includes("/icons/apple.png"),
    path,
  );
}
const manifest = await (
  await read("/manifest.webmanifest", 200, "json")
).json();
assert.equal(manifest.start_url, "/trips");
assert.equal(manifest.display, "standalone");
for (const file of ["apple", "travel-192", "travel-512", "maskable"]) {
  const result = await read("/icons/" + file + ".png", 200, "image/png");
  const bytes = Buffer.from(await result.arrayBuffer());
  assert.equal(bytes.readUInt32BE(0), 0x89504e47);
}
for (const path of [
  "/api/me",
  "/api/trips",
  "/api/trips/00000000-0000-4000-8000-000000000000",
]) {
  await read(path, 401, "application/json");
}
