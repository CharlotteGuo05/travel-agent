import "server-only";
import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from "node:crypto";
import type { PoolClient } from "pg";
import type { NextRequest } from "next/server";
import { result, settings } from "./auth";
import { database } from "./database";
import {
  partBytes,
  maxBookingBytes,
  type BookingFile,
} from "../../features/trip/booking";

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
function key(id: string) {
  return Buffer.from(
    hkdfSync("sha256", settings().key, id, "booking-parts-v1", 32),
  );
}
function seal(bytes: Buffer, id: string, part: number) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(id), iv);
  cipher.setAAD(Buffer.from(String(part)));
  const data = Buffer.concat([cipher.update(bytes), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]);
}
function unseal(data: Buffer, id: string, part: number) {
  const cipher = createDecipheriv("aes-256-gcm", key(id), data.subarray(0, 12));
  cipher.setAAD(Buffer.from(String(part)));
  cipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]);
}
const missing = () => result({ error: "Attachment unavailable." }, 404);
const invalid = () =>
  result({ error: "Check the attachment size and format." }, 422);
const actor = `from travel.trips t join travel.sessions s on s.token_hash=$1 and s.revoked_at is null and s.expires_at>now()
left join travel.trip_members m on m.trip_id=t.id and m.user_id=s.user_id`;

export async function bookingFile(
  req: NextRequest,
  hash: Buffer,
  trip: string,
  id: string,
) {
  if (!uuid.test(id)) return missing();
  if (req.method === "GET") return download(hash, trip, id);
  if (req.method !== "PUT") return invalid();
  const size = Number(req.headers.get("x-file-size"));
  const part = Number(req.headers.get("x-file-part"));
  const mime = req.headers.get("content-type");
  const length = Math.min(partBytes, size - part * partBytes);
  if (
    !Number.isInteger(size) ||
    size < 1 ||
    size > maxBookingBytes ||
    !Number.isInteger(part) ||
    part < 0 ||
    length < 1 ||
    !mime ||
    !["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(
      mime,
    ) ||
    Number(req.headers.get("content-length")) !== length
  )
    return invalid();
  const bytes = Buffer.from(await req.arrayBuffer());
  if (bytes.length !== length) return invalid();
  if (!part) {
    const head = bytes.subarray(0, 12).toString("hex");
    if (
      !(mime === "application/pdf"
        ? head.startsWith("255044462d")
        : mime === "image/png"
          ? head.startsWith("89504e470d0a1a0a")
          : mime === "image/jpeg"
            ? head.startsWith("ffd8ff")
            : head.startsWith("52494646") && head.endsWith("57454250"))
    )
      return invalid();
  }
  const db = await database().connect();
  let committed = false;
  try {
    await db.query("begin");
    const {
      rows: [user],
    } = await db.query(
      `select s.user_id ${actor} where t.id=$2 and (t.owner_id=s.user_id or m.role='editor') for update of s`,
      [hash, trip],
    );
    if (!user) return missing();
    if (!part) {
      await db.query(
        "select id from travel.users where id=$1 for no key update",
        [user.user_id],
      );
      await db.query(
        "delete from travel.booking_files where track_id is null and created_at<now()-interval '24 hours'",
      );
      const {
        rows: [used],
      } = await db.query(
        "select coalesce(sum(size),0)::int as bytes,count(*)::int as files from travel.booking_files where user_id=$1 and track_id is null and id<>$2",
        [user.user_id, id],
      );
      if (used.bytes + size > maxBookingBytes * 2 || used.files >= 150)
        return result(
          { error: "Too many unfinished uploads. Try again later." },
          429,
        );
      await db.query(
        "insert into travel.booking_files(id,trip_id,user_id,size,mime) values($1,$2,$3,$4,$5) on conflict do nothing",
        [id, trip, user.user_id, size, mime],
      );
    }
    const file = await db.query(
      "select id from travel.booking_files where id=$1 and trip_id=$2 and user_id=$3 and size=$4 and mime=$5 and track_id is null for update",
      [id, trip, user.user_id, size, mime],
    );
    if (!file.rowCount) return missing();
    await db.query(
      "insert into travel.booking_parts(file_id,part,payload) values($1,$2,$3) on conflict(file_id,part) do update set payload=excluded.payload",
      [id, part, seal(bytes, id, part)],
    );
    await db.query("commit");
    committed = true;
    return result({ ok: true });
  } finally {
    try {
      if (!committed) await db.query("rollback");
    } finally {
      db.release();
    }
  }
}

// Called inside the Track transaction. Never trust client sizes or accept another traveler's file.
export async function attachFiles(
  db: PoolClient,
  trip: string,
  track: string,
  user: string,
  files: BookingFile[],
) {
  const keep: string[] = [];
  for (const file of files) {
    if (file.data.startsWith("data:")) continue;
    const id = file.data.split("/").pop()!;
    if (
      !uuid.test(id) ||
      file.data !== "/api/trips/" + trip + "/files/" + id ||
      keep.includes(id)
    )
      return false;
    const saved = await db.query(
      `update travel.booking_files f set track_id=$1,shared=$2
where id=$3 and trip_id=$4 and user_id=$5 and (track_id is null or track_id=$1)
and size=$6 and mime=$7 and (select count(*) from travel.booking_parts where file_id=f.id)=(size+$8-1)/$8`,
      [
        track,
        file.shared === true,
        id,
        trip,
        user,
        file.size,
        file.mime,
        partBytes,
      ],
    );
    if (!saved.rowCount) return false;
    keep.push(id);
  }
  await db.query(
    "delete from travel.booking_files where track_id=$1 and user_id=$2 and not(id=any($3::uuid[]))",
    [track, user, keep],
  );
  return true;
}
export async function download(hash: Buffer, trip: string, id: string) {
  if (!uuid.test(id)) return missing();
  const {
    rows: [file],
  } = await database().query(
    `select f.mime,f.size ${actor} join travel.booking_files f on f.trip_id=t.id
where t.id=$2 and f.id=$3 and f.track_id is not null and (t.owner_id=s.user_id or m.user_id is not null)
and (f.user_id=s.user_id or f.shared)`,
    [hash, trip, id],
  );
  if (!file) return missing();
  let part = 0;
  return new Response(
    new ReadableStream<Uint8Array>({
      async pull(controller) {
        const {
          rows: [row],
        } = await database().query(
          "select payload from travel.booking_parts where file_id=$1 and part=$2",
          [id, part],
        );
        if (!row) throw Error("File unavailable");
        controller.enqueue(new Uint8Array(unseal(row.payload, id, part)));
        part++;
        if (part * partBytes >= file.size) controller.close();
      },
    }),
    {
      headers: {
        "Content-Type": file.mime,
        "Content-Length": String(file.size),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
        "Cross-Origin-Resource-Policy": "same-origin",
      },
    },
  );
}
