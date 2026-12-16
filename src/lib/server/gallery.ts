import { download } from "./booking-files";
import "server-only";
import { database } from "./database";
import { result } from "./auth";
import { NextResponse } from "next/server";
import { decryptBooking } from "./booking";
import sharp from "sharp";

// The same visibility rule applies to the index and every image request.
export const photos = `from travel.trip_tracks x join travel.attachments a on a.track_id=x.id
where x.trip_id=t.id and a.kind='photo' and (a.visibility='trip_members' or a.uploader_id=s.user_id)`;

export const galleryIndex = `array(select a.id from travel.trip_tracks x join (
 select id,track_id,uploader_id,visibility='trip_members' as shared from travel.attachments where kind='photo'
 union all select id,track_id,user_id,shared from travel.booking_photos
 ) a on a.track_id=x.id where x.trip_id=t.id and (a.shared or a.uploader_id=s.user_id)
 order by x.local_date,x.starts_at nulls last,x.created_at,x.id,a.id)`;

export async function galleryPhoto(
  hash: Buffer,
  id: string,
  photo: string,
  access: string,
  session: string,
) {
  const missing = () => result({ error: "Photo unavailable." }, 404);
  const {
    rows: [item],
  } = await database().query(
    `select b.payload,p.position,p.user_id,p.track_id,(p.user_id=s.user_id) as own
 from travel.trips t join travel.sessions s on ${session}
 join travel.trip_tracks x on x.trip_id=t.id
 join travel.booking_photos p on p.track_id=x.id
 join travel.private_bookings b on b.track_id=x.id and b.user_id=p.user_id
 where t.id=$2 and ${access} and p.id::text=$3 and (p.shared or p.user_id=s.user_id)`,
    [hash, id, photo],
  );
  if (item) {
    const file = decryptBooking(item.payload, item.track_id, item.user_id)
      .files?.[item.position];
    if (file?.kind !== "photo" || (!item.own && !file.shared)) return missing();
    if (file.mime) {
      const response = await download(hash, id, file.data.split("/").pop()!);
      if (!response.ok) return missing();
      return imageResponse(Buffer.from(await response.arrayBuffer()));
    }
    return imageResponse(Buffer.from(file.data.split(",")[1], "base64"));
  }
  const { rows } = await database().query(
    `select (select a.object_path ${photos} and a.id::text=$3) as path
from travel.trips t join travel.sessions s on ${session} where t.id=$2 and ${access}`,
    [hash, id, photo],
  );
  const path: string | undefined = rows[0]?.path;
  if (
    !path ||
    path.split("/").some((part) => !part || part === "." || part === "..")
  )
    return missing();
  const {
    SUPABASE_URL: origin,
    SUPABASE_SERVICE_ROLE_KEY: key,
    TRIP_PHOTO_BUCKET: bucket,
  } = process.env;
  if (!origin || !key || !bucket) return missing();
  const url = new URL(
    "/storage/v1/object/authenticated/" +
      [bucket, ...path.split("/")].map(encodeURIComponent).join("/"),
    origin,
  );
  if (url.protocol !== "https:") return missing();
  const response = await fetch(url, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
    headers: { apikey: key, Authorization: "Bearer " + key },
  });
  if (!response.ok || !response.body) return missing();
  const reader = response.body.getReader();
  let size = 0;
  const chunks: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 10000000) {
      await reader.cancel();
      return missing();
    }
    chunks.push(value);
  }
  return imageResponse(Buffer.concat(chunks));
}
async function imageResponse(bytes: Buffer) {
  const source = sharp(bytes, { limitInputPixels: 25000000 });
  const { format } = await source.metadata();
  if (!["jpeg", "png", "webp"].includes(format))
    return result({ error: "Photo unavailable." }, 404);
  const image = await source
    .rotate()
    .resize({
      width: 1600,
      height: 1600,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp()
    .toBuffer();
  return new NextResponse(new Uint8Array(image), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
