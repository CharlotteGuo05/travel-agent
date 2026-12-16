import "server-only";
import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from "node:crypto";
import type { PoolClient } from "pg";
import { settings } from "./auth";
import {
  filesOf,
  maxBookingBytes,
  withinBookingLimits,
  isMailHost,
  linkError,
  sharedFields,
  type BookingFile,
  type BookingPreview,
  type Booking,
  emptyBooking,
} from "../../features/trip/booking";

export function validBooking(value: Booking) {
  if (
    !value ||
    typeof value.confirmation !== "string" ||
    value.confirmation.length > 200 ||
    typeof value.link !== "string" ||
    (value.gmail !== undefined && typeof value.gmail !== "string") ||
    linkError(value) ||
    (value.file !== undefined && value.files !== undefined) ||
    (value.files !== undefined && !Array.isArray(value.files)) ||
    value.file === null
  )
    return false;
  const files = filesOf(value);
  if (!withinBookingLimits(files.length, 0)) return false;
  let total = 0;
  let inline = 0;
  for (const file of files) {
    if (!validFile(file)) return false;
    if (file.data.startsWith("data:")) {
      const size = Buffer.byteLength(
        file.data.slice(file.data.indexOf(",") + 1),
        "base64",
      );
      inline += size;
      if (inline > 25_000_000) return false;
      total += size;
    } else total += file.size!;
    if (total > maxBookingBytes) return false;
  }
  return true;
}
function validFile(file: BookingFile) {
  if (
    !file ||
    (file.kind !== undefined &&
      !["ticket", "photo", "qr"].includes(file.kind)) ||
    !file.name ||
    typeof file.name !== "string" ||
    file.name.length > 255 ||
    typeof file.data !== "string" ||
    file.data.length > 33_333_436
  )
    return false;
  if (file.data.startsWith("/api/"))
    return (
      file.data.length < 120 &&
      typeof file.size === "number" &&
      Number.isSafeInteger(file.size) &&
      file.size > 0 &&
      typeof file.mime === "string" &&
      (file.mime !== "application/pdf" || !file.kind || file.kind === "ticket")
    );
  if (file.size !== undefined || file.mime !== undefined) return false;
  const match =
    /^data:(application\/pdf|image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(
      file.data,
    );
  if (
    !match ||
    (match[1] === "application/pdf" &&
      (file.kind === "photo" || file.kind === "qr"))
  )
    return false;
  const bytes = Buffer.from(match[2], "base64");
  if (bytes.length > maxBookingBytes) return false;
  const head = bytes.subarray(0, 12).toString("hex");
  return match[1] === "application/pdf"
    ? head.startsWith("255044462d")
    : match[1] === "image/jpeg"
      ? head.startsWith("ffd8ff")
      : match[1] === "image/png"
        ? head.startsWith("89504e470d0a1a0a")
        : head.startsWith("52494646") && head.endsWith("57454250");
}
function key() {
  return Buffer.from(
    hkdfSync("sha256", settings().key, "", "travel-private-booking-v1", 32),
  );
}
export async function readBooking(
  db: PoolClient,
  id: string,
  user: string,
  preview = false,
): Promise<BookingPreview> {
  const { rows } = await db.query(
    "select user_id,payload from travel.private_bookings where track_id=$1 and (user_id=$2 or $3::boolean)",
    [id, user, preview],
  );
  const own: BookingPreview = { ...emptyBooking };
  const shared: Booking[] = [];
  for (const row of rows) {
    const b = decryptBooking(row.payload, id, row.user_id);
    if (row.user_id === user) Object.assign(own, b);
    else {
      if (b.gmail || isMailHost(b.link)) own.gmailRestricted = true;
      const fields = sharedFields(b);
      if (fields.confirmation || fields.link || fields.files?.length)
        shared.push(fields);
    }
  }
  if (shared.length) own.sharedBookings = shared;
  return own;
}
export function decryptBooking(
  data: Buffer,
  id: string,
  user: string,
): Booking {
  const dec = createDecipheriv("aes-256-gcm", key(), data.subarray(0, 12));
  dec.setAAD(Buffer.from(id + ":" + user));
  dec.setAuthTag(data.subarray(12, 28));
  return JSON.parse(
    Buffer.concat([dec.update(data.subarray(28)), dec.final()]).toString(),
  );
}
export async function writeBooking(
  db: PoolClient,
  id: string,
  user: string,
  value: Booking,
) {
  const files = filesOf(value).map(
    ({ name, data, kind, shared, size, mime }) => ({
      size,
      mime,
      name,
      data,
      kind: kind ?? "ticket",
      shared: shared === true,
    }),
  );
  await db.query(
    "delete from travel.booking_photos where track_id=$1 and user_id=$2",
    [id, user],
  );
  if (!files.length && !value.link && !value.confirmation && !value.gmail) {
    await db.query(
      "delete from travel.private_bookings where track_id=$1 and user_id=$2",
      [id, user],
    );
    return;
  }
  const iv = randomBytes(12);
  const enc = createCipheriv("aes-256-gcm", key(), iv);
  enc.setAAD(Buffer.from(id + ":" + user));
  const content = Buffer.concat([
    enc.update(
      JSON.stringify({
        confirmation: value.confirmation,
        link: isMailHost(value.link) ? "" : value.link,
        gmail: value.gmail || (isMailHost(value.link) ? value.link : ""),
        shareLink:
          !!value.link && !isMailHost(value.link) && value.shareLink === true,
        shareConfirmation:
          !!value.confirmation && value.shareConfirmation === true,
        files,
      }),
    ),
    enc.final(),
  ]);
  await db.query(
    "insert into travel.private_bookings(track_id,user_id,payload) values ($1,$2,$3) on conflict(track_id,user_id) do update set payload=excluded.payload",
    [id, user, Buffer.concat([iv, enc.getAuthTag(), content])],
  );
  for (const [index, file] of files.entries()) {
    if (file.kind === "photo")
      await db.query(
        "insert into travel.booking_photos(track_id,user_id,position,shared) values ($1,$2,$3,$4)",
        [id, user, index, file.shared],
      );
  }
}
