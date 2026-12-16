export const maxBookingFiles = 50;
export const partBytes = 2_000_000;
export const maxBookingBytes = 100_000_000;
export const fileLimitLabel = `Up to ${maxBookingFiles} files · ${maxBookingBytes / 1_000_000} MB total.`;
export function withinBookingLimits(count: number, bytes: number) {
  return count <= maxBookingFiles && bytes <= maxBookingBytes;
}

export type BookingFile = {
  name: string;
  data: string;
  source?: File;
  size?: number;
  mime?: string;
  kind?: "ticket" | "qr" | "photo";
  shared?: boolean;
};
export type Booking = {
  confirmation: string;
  link: string;
  gmail?: string;
  shareConfirmation?: boolean;
  shareLink?: boolean;
  file?: BookingFile; // v1, private
  files?: BookingFile[];
};
export type BookingPreview = Booking & {
  sharedBookings?: Booking[];
  gmailRestricted?: boolean;
};
export function filesOf(b: Booking) {
  return b.files ?? (b.file ? [b.file] : []);
}
export function isMailHost(link: string) {
  if (!safeLink(link)) return false;
  const host = new URL(link).hostname.replace(/\.+$/, "");
  return /(^|\.)(mail\.google\.com|gmail\.com|googlemail\.com|mail\.googleusercontent\.com)$/.test(
    host,
  );
}
export function gmailThread(link: string) {
  if (!safeLink(link)) return false;
  const u = new URL(link);
  return (
    u.origin === "https://mail.google.com" &&
    /^\/mail\/(?:u\/[^/]+\/)?$/.test(u.pathname) &&
    (/^#[^#?]+\/[a-zA-Z0-9_-]{8,}$/.test(u.hash) ||
      /^([a-zA-Z0-9_-]{8,})$/.test(u.searchParams.get("th") ?? ""))
  );
}
export function linkError(b: Booking) {
  if (b.link && !safeLink(b.link)) return "Enter an HTTPS link.";
  if (b.gmail && !gmailThread(b.gmail))
    return "Open a message in Gmail and paste its mail.google.com link.";
  if (b.link && isMailHost(b.link) && (!gmailThread(b.link) || b.gmail))
    return "Use the Gmail field for one message link.";
  return "";
}
// Whitelist what can cross accounts. Never pass through a booking object.
export function sharedFields(b: Booking): Booking {
  return {
    confirmation: b.shareConfirmation === true ? b.confirmation : "",
    link:
      b.shareLink === true && safeLink(b.link) && !isMailHost(b.link)
        ? b.link
        : "",
    files: filesOf(b)
      .filter((f) => f.shared === true)
      .map(({ name, data, kind, size, mime }) => ({
        name,
        data,
        kind,
        size,
        mime,
      })),
  };
}
export const emptyBooking: Booking = { confirmation: "", link: "" };
export function safeLink(link: string) {
  try {
    const url = new URL(link);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      link.length <= 2048
    );
  } catch {
    return false;
  }
}
export type FlightInfo = {
  airline: string;
  flightNumber: string;
  departure: string;
  arrival: string;
  date: string;
  time: string;
  endDate: string;
  endTime: string;
  timeZone: string;
  endTimeZone: string;
  title: string;
};
