import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { resolveDestinations } from "./places";
import sharp from "sharp";
import { database } from "./database";
import { settings, result, withSession } from "./auth";
import { digest, isToken } from "./credentials";
import { validateTrip } from "../../features/trip/model";

const access = `(t.owner_id=s.user_id or exists (
 select 1 from travel.trip_members m where m.trip_id=t.id and m.user_id=s.user_id))`;
const validSession = `s.token_hash=$1 and s.revoked_at is null and s.expires_at>now()`;

async function create(request: NextRequest, hash: Buffer) {
  if (Number(request.headers.get("content-length")) > 4 * 1024 * 1024)
    return result({ error: "Use a photo smaller than 4 MB." }, 413);
  const form = await request.formData().catch(() => null);
  if (!form) return result({ error: "Expected form data." }, 400);
  const field = (name: string) => String(form.get(name) ?? "").trim();
  let submitted: unknown;
  try {
    submitted = JSON.parse(field("destinations"));
  } catch {
    return result({ error: "Select a destination." }, 422);
  }
  const destinations = resolveDestinations(submitted);
  if (!destinations)
    return result(
      { error: "Select a country, city and time zone for each stop." },
      422,
    );
  const input = {
    ...destinations[0],
    startDate: field("startDate"),
    endDate: field("endDate"),
    emoji: field("emoji"),
  };
  const error = validateTrip(input);
  if (error) return result({ error }, 422);
  const file = form.get("image");
  let image: Buffer | null = null;
  if (file instanceof File && file.size) {
    if (input.emoji || file.size >= 4000000)
      return result({ error: "Choose one cover under 4 MB." }, 422);
    try {
      const source = sharp(Buffer.from(await file.arrayBuffer()), {
        limitInputPixels: 25000000,
      });
      const { format } = await source.metadata();
      if (!["jpeg", "png", "webp"].includes(format)) throw new Error();
      image = await source
        .rotate()
        .resize({
          width: 800,
          height: 800,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 78 })
        .toBuffer();
      if (image.length > 524288) throw new Error();
    } catch {
      return result(
        { error: "Choose a smaller JPEG, PNG or WebP photo." },
        422,
      );
    }
  }
  const {
    rows: [trip],
  } = await database().query(
    `insert into travel.trips (owner_id,city,country,start_date,end_date,time_zone,cover_emoji,cover_image,destinations)
 select s.user_id,$2,$3,$4,$5,$6,$7,$8,$9::jsonb from travel.sessions s where ${validSession}
 returning id`,
    [
      hash,
      input.city,
      input.country,
      input.startDate,
      input.endDate,
      input.timeZone,
      input.emoji || null,
      image,
      JSON.stringify(destinations),
    ],
  );
  return trip ? result(trip, 201) : result({ error: "Signed out." }, 401);
}

export async function tripRequest(
  request: NextRequest,
  id?: string,
  cover = false,
) {
  try {
    if (
      !request.cookies.has("__Host-travel") &&
      !request.cookies.has("travel_local")
    )
      return result({ error: "Signed out." }, 401);
    const { origin, name } = settings();
    if (request.method === "POST" && request.headers.get("origin") !== origin)
      return result({ error: "Unexpected request origin." }, 403);
    const token = request.cookies.get(name)?.value;
    if (!isToken(token)) return result({ error: "Signed out." }, 401);
    const hash = digest(token);
    if (id && !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id))
      return result({ error: "Trip unavailable." }, 404);
    if (cover) {
      const {
        rows: [row],
      } = await database().query(
        `select t.cover_image from travel.trips t join travel.sessions s on ${validSession} where t.id=$2 and ${access}`,
        [hash, id],
      );
      return row?.cover_image
        ? new NextResponse(row.cover_image, {
            headers: {
              "Content-Type": "image/webp",
              "Cache-Control": "private, no-store",
              "X-Content-Type-Options": "nosniff",
            },
          })
        : result({ error: "Cover unavailable." }, 404);
    }
    const session = await database().query(
      `update travel.sessions s set expires_at=now()+interval '30 days' where ${validSession}`,
      [hash],
    );
    if (!session.rowCount) return result({ error: "Signed out." }, 401);
    if (request.method === "POST") return await create(request, hash);
    const { rows } = await database().query(
      `select t.id,t.city,t.country,t.destinations,t.start_date::text as "startDate",t.end_date::text as "endDate",
 t.time_zone as "timeZone",coalesce(t.cover_emoji,'') as emoji,t.cover_image is not null as "hasImage",
 t.owner_id=s.user_id as owned,
 array_prepend(owner.display_name,array(
   select u.display_name from travel.trip_members m join travel.users u on u.id=m.user_id
   where m.trip_id=t.id and u.id<>t.owner_id order by u.display_name)) as travelers
 from travel.trips t join travel.users owner on owner.id=t.owner_id join travel.sessions s on ${validSession}
 where ${access} and ($2::uuid is null or t.id=$2) order by t.start_date,t.id`,
      [hash, id ?? null],
    );
    if (id && !rows.length) return result({ error: "Trip unavailable." }, 404);
    return withSession(result(id ? rows[0] : { trips: rows }), token);
  } catch {
    return result({ error: "Trips are unavailable. Please try again." }, 503);
  }
}
