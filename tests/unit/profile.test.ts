import { test, expect } from "vitest";
import { parseProfile, initials } from "../../src/features/me/profile";
test("normalizes names and preserves non-Latin characters", () => {
  expect(parseProfile({ displayName: "  林  ", avatar: "Sun" })).toEqual({
    displayName: "林",
    avatar: "Sun",
  });
  expect(initials("Charlotte Guo")).toBe("CG");
  expect(initials("林")).toBe("林");
});
test("rejects blank, multiline and overlong names, unlisted avatars and account selectors", () => {
  const valid = { displayName: "A", avatar: "Plane" };
  for (const data of [
    null,
    {},
    ...[" ", "A\nB", "x".repeat(41)].map((displayName) => ({
      ...valid,
      displayName,
    })),
    { ...valid, avatar: "other" },
    { ...valid, userId: "other" },
  ])
    expect(parseProfile(data)).toBeNull();
});
