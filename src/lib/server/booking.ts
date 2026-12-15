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
  safeLink,
  type Booking,
  emptyBooking,
} from "../../features/trip/booking";

export function validBooking(value: Booking) {
  if (
    !value ||
    typeof value.confirmation !== "string" ||
    value.confirmation.length > 200 ||
    typeof value.link !== "string" ||
    (value.link && !safeLink(value.link))
  )
    return false;
  if (value.file === undefined) return true;
  const file = value.file;
  if (
    !file ||
    typeof file.name !== "string" ||
    file.name.length > 255 ||
    typeof file.data !== "string" ||
    file.data.length > 4000100
  )
    return false;
  const match =
    /^data:(application\/pdf|image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+=*)$/.exec(
      file.data,
    );
  if (!match) return false;
  const bytes = Buffer.from(match[2], "base64");
  if (bytes.length > 3000000) return false;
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
  return hkdfSync(
    "sha256",
    settings().key,
    "",
    "travel-private-booking-v1",
    32,
  );
}
export async function readBooking(
  db: PoolClient,
  id: string,
  user: string,
): Promise<Booking> {
  const {
    rows: [row],
  } = await db.query(
    "select payload from travel.private_bookings where track_id=$1 and user_id=$2",
    [id, user],
  );
  if (!row) return emptyBooking;
  const data: Buffer = row.payload;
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
  if (!value.file && !value.link && !value.confirmation) {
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
        link: value.link,
        file: value.file && { name: value.file.name, data: value.file.data },
      }),
    ),
    enc.final(),
  ]);
  await db.query(
    "insert into travel.private_bookings(track_id,user_id,payload) values ($1,$2,$3) on conflict(track_id,user_id) do update set payload=excluded.payload",
    [id, user, Buffer.concat([iv, enc.getAuthTag(), content])],
  );
}
