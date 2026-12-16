import { test, expect } from "vitest";
import {
  gmailThread,
  withinBookingLimits,
  sharedFields,
  filesOf,
  linkError,
} from "../../src/features/trip/booking";

const gmail = "https://mail.google.com/mail/u/1/#inbox/ABC12345678";
test("Gmail message links require an HTTPS Gmail origin and a thread", () => {
  expect(gmailThread(gmail)).toBe(true);
  expect(
    gmailThread("https://mail.google.com/mail/u/0/?view=pt&th=abc12345678"),
  ).toBe(true);
  for (const bad of [
    gmail.replace("https:", "http:"),
    gmail.replace(".com/", ".com.example.org/"),
    "https://mail.google.com/mail/u/0/#inbox",
    "javascript:alert(1)",
  ])
    expect(gmailThread(bad)).toBe(false);
  expect(linkError({ confirmation: "", link: gmail, gmail })).toBeTruthy();
});
test("the shared projection omits mail, legacy attachments and unshared values", () => {
  const b = {
    confirmation: "secret",
    link: gmail,
    shareLink: true,
    gmail,
    file: { name: "me", data: "secret" },
  };
  expect(filesOf(b)).toHaveLength(1);
  expect(sharedFields(b)).toEqual({ confirmation: "", link: "", files: [] });
  const link = "https://example.org/book";
  expect(
    sharedFields({
      ...b,
      link,
      shareConfirmation: true,
      files: [b.file, { name: "QR", data: "public", shared: true }],
    }),
  ).toEqual({
    confirmation: "secret",
    link,
    files: [{ name: "QR", data: "public" }],
  });
});

test("booking limits apply to combined bytes and file count", () => {
  expect(withinBookingLimits(50, 100_000_000)).toBe(true);
  expect(withinBookingLimits(51, 1)).toBe(false);
  expect(withinBookingLimits(1, 100_000_001)).toBe(false);
});
