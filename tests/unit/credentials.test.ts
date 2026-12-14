import { expect, test } from "vitest";
import { randomBytes } from "node:crypto";
import {
  decryptID,
  encryptID,
  digest,
  issueToken,
  isToken,
} from "../../src/lib/server/credentials";
test("generated secrets are distinct, opaque and case-sensitive", () => {
  const id = issueToken();
  expect(isToken(id)).toBe(true);
  expect(issueToken()).not.toBe(id);
  expect(isToken("")).toBe(false);
  expect(isToken(id + "!")).toBe(false);
  expect(digest(id)).toHaveLength(32);
  expect(digest("A")).not.toEqual(digest("a"));
});
test("a recoverable UserID is authenticated and bound to its hash", () => {
  const key = randomBytes(32),
    id = issueToken(),
    hash = digest(id);
  const data = encryptID(id, key);
  expect(data).not.toEqual(encryptID(id, key));
  expect(decryptID(data, hash, key)).toBe(id);
  expect(() => decryptID(data, digest("another"), key)).toThrow();
  data[16] ^= 1;
  expect(() => decryptID(data, hash, key)).toThrow();
});
