import { expect, test } from "vitest";
import { placesReason } from "../../src/lib/server/places-error";
test("only known Places failure codes reach diagnostics", () => {
  expect(
    placesReason(403, { error: { details: [{ reason: "SERVICE_DISABLED" }] } }),
  ).toBe("SERVICE_DISABLED");
  expect(
    placesReason(400, { error: { details: [{ reason: "private input" }] } }),
  ).toBe("INVALID_REQUEST");
  expect(placesReason(429, null)).toBe("QUOTA_EXCEEDED");
  expect(placesReason(503, { error: { details: "bad response" } })).toBe(
    "PROVIDER_ERROR",
  );
});
