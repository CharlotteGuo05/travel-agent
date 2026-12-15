import "server-only";
import { database } from "./database";
import { result } from "./auth";
import { NextResponse } from "next/server";
import sharp from "sharp";

// The same visibility rule applies to the index and every image request.
export const photos = `from travel.trip_tracks x join travel.attachments a on a.track_id=x.id
where x.trip_id=t.id and a.kind='photo' and (a.visibility='trip_members' or a.uploader_id=s.user_id)`;

export async function galleryPhoto(
  hash: Buffer,
  id: string,
  photo: string,
  access: string,
  session: string,
) {
  const missing = () => result({ error: "Photo unavailable." }, 404);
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
  const source = sharp(Buffer.concat(chunks), { limitInputPixels: 25000000 });
  const { format } = await source.metadata();
  if (!["jpeg", "png", "webp"].includes(format)) return missing();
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
