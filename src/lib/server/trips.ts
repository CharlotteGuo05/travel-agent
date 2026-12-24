import { travelTimes } from "./routes";
import { dayPlan } from "../../features/map/stops";
import type { Track } from "../../features/trip/track";
import { validDate } from "../../features/trip/model";
import { bookingFile } from "./booking-files";
import "server-only";
import type { Destination } from "../../features/trip/places";
import { meteoForecast } from "./open-meteo";
import { googleForecast } from "./google-weather";
import { NextRequest, NextResponse } from "next/server";
import { resolveDestinations } from "./places";
import { discussion } from "./discussion";
import { galleryIndex, galleryPhoto } from "./gallery";
import { tracks, trackJSON } from "./tracks";
import { placeZone, suggestPlaces } from "./google-places";
import { lookup } from "./flight-import";
import sharp from "sharp";
import { database } from "./database";
import { settings, result, withSession } from "./auth";
import { digest, isToken } from "./credentials";
import { validateTrip } from "../../features/trip/model";

const canEdit = `(t.owner_id=s.user_id or exists(select from travel.trip_members m where m.trip_id=t.id and m.user_id=s.user_id and m.role='editor'))`;
const access = `(t.owner_id=s.user_id or exists (
 select 1 from travel.trip_members m where m.trip_id=t.id and m.user_id=s.user_id))`;
const validSession = `s.token_hash=$1 and s.revoked_at is null and s.expires_at>now()`;

async function save(request: NextRequest, hash: Buffer, id?: string) {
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
  const blank =
    Array.isArray(submitted) && !submitted.length && field("draft") === "1";
  const destinations = blank ? [] : resolveDestinations(submitted);
  if (!destinations)
    return result({ error: "Select a city for each stop." }, 422);
  const input = {
    ...(destinations[0] ?? {
      city: "",
      country: "",
      timeZone: field("timeZone"),
    }),
    startDate: field("startDate"),
    endDate: field("endDate"),
    emoji: field("emoji"),
  };
  const error = validateTrip(
    blank ? { ...input, city: "Draft", country: "Draft" } : input,
  );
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
  if (id) {
    const { rows } = await database().query(
      `select x.title from travel.trip_tracks x join travel.trips t on x.trip_id=t.id join travel.sessions s on ${validSession}
where t.id=$2 and ${canEdit} and (x.local_date not between $3::date and $4::date or x.end_date not between $3::date and $4::date) order by x.local_date`,
      [hash, id, input.startDate, input.endDate],
    );
    if (rows.length)
      return result(
        {
          error: "Outside these dates: " + rows.map((r) => r.title).join(", "),
        },
        409,
      );
  }
  const {
    rows: [trip],
  } = await database().query(
    id
      ? `update travel.trips t set city=case when $12 then t.city else $2 end,country=case when $12 then t.country else $3 end,start_date=$4,end_date=$5,time_zone=case when $12 then t.time_zone else $6 end,cover_emoji=$7,
cover_image=case when $11::boolean then t.cover_image else $8::bytea end,destinations=$9::jsonb
from travel.sessions s where ${validSession} and ${canEdit} and t.id=$10 returning t.id`
      : `insert into travel.trips (owner_id,city,country,start_date,end_date,time_zone,cover_emoji,cover_image,destinations)
 select s.user_id,$2,$3,$4,$5,$6,$7,$8,$9::jsonb from travel.sessions s where ${validSession}
 returning id`,
    [
      hash,
      input.city || null,
      input.country || null,
      input.startDate,
      input.endDate,
      input.timeZone,
      input.emoji || null,
      image,
      JSON.stringify(destinations),
      ...(id
        ? [
            id,
            field("keepImage") === "1" && !input.emoji && !image,
            blank && field("legacy") === "1",
          ]
        : []),
    ],
  );
  if (id && !trip) return result({ error: "Trip unavailable." }, 404);
  return trip
    ? result(trip, id ? 200 : 201)
    : result({ error: "Signed out." }, 401);
}

export async function tripRequest(
  request: NextRequest,
  id?: string,
  cover = false,
  mode?:
    | "routes"
    | "weather"
    | "files"
    | "discussion"
    | "gallery"
    | "tracks"
    | "flight"
    | "places",
  trackId?: string,
) {
  try {
    if (
      !request.cookies.has("__Host-travel") &&
      !request.cookies.has("travel_local")
    )
      return result({ error: "Signed out." }, 401);
    const { origin, name } = settings();
    if (request.method !== "GET" && request.headers.get("origin") !== origin)
      return result({ error: "Unexpected request origin." }, 403);
    const token = request.cookies.get(name)?.value;
    if (!isToken(token)) return result({ error: "Signed out." }, 401);
    const hash = digest(token);
    if (id && !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id))
      return result({ error: "Trip unavailable." }, 404);
    if (id && mode === "routes") {
      const data = await request.json().catch(() => null);
      const { day, from, to } = data ?? {};
      const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
      if (
        typeof day !== "string" ||
        !validDate(day) ||
        ![from, to].every((p) => typeof p?.id === "string" && uuid.test(p.id))
      )
        return result({ error: "Invalid route." }, 400);
      // Reconstruct waypoints from member-visible records. Never proxy arbitrary coordinates.
      const { rows } = await database().query<{ item: Track }>(
        `select ${trackJSON} as item from travel.trip_tracks x join travel.trips t on t.id=x.trip_id
        join travel.sessions s on ${validSession}
        where t.id=$2 and ${access} and x.id in ($3,$4) and $5::date between t.start_date and t.end_date`,
        [hash, id, from.id, to.id, day],
      );
      const { stops } = dayPlan(
        rows.map((r) => r.item),
        day,
      );
      const [a, b] = [from, to].map((p) =>
        stops.find(
          (s) =>
            s.trackId === p.id &&
            s.version === p.version &&
            s.event === p.event,
        ),
      );
      if (!a || !b || a === b)
        return result({ error: "Route unavailable." }, 404);
      const estimates = await travelTimes(a, b, request.signal);
      return estimates
        ? result(estimates)
        : result({ error: "Routes unavailable.", code: "MISSING_KEY" }, 503);
    }
    if (id && mode === "weather") {
      const cityId = Number(request.nextUrl.searchParams.get("cityId"));
      if (!Number.isSafeInteger(cityId) || cityId <= 0)
        return result({ error: "Invalid destination." }, 400);
      const {
        rows: [trip],
      } = await database().query<{ destinations: Destination[] }>(
        `select t.destinations from travel.trips t join travel.sessions s on ${validSession} where t.id=$2 and ${access}`,
        [hash, id],
      );
      const city = trip?.destinations?.find((c) => c.cityId === cityId);
      if (!city) return result({ error: "Destination unavailable." }, 404);
      const days =
        request.nextUrl.searchParams.get("provider") === "open-meteo"
          ? await meteoForecast(city)
          : await googleForecast(city);
      return days
        ? result({ days })
        : result({ error: "Weather unavailable." }, 503);
    }
    if (id && mode === "files" && trackId)
      return await bookingFile(request, hash, id, trackId);
    if (id && mode === "places") {
      const data = await request.json().catch(() => null);
      const lookupZone =
        typeof data?.placeId === "string" &&
        /^[a-zA-Z0-9_-]{1,1024}$/.test(data.placeId);
      if (
        !lookupZone &&
        (typeof data?.input !== "string" ||
          data.input.trim().length < 2 ||
          data.input.length > 250)
      )
        return result({ error: "Invalid location." }, 422);
      const access = await database().query(
        `select 1 from travel.trips t join travel.sessions s on ${validSession} where t.id=$2 and ${canEdit}`,
        [hash, id],
      );
      if (!access.rowCount) return result({ error: "Trip unavailable." }, 403);
      if (lookupZone) return await placeZone(data.placeId);
      return await suggestPlaces(data.input.trim(), data.airport === true);
    }
    if (id && mode === "flight") {
      const data = await request.json().catch(() => null);
      if (
        !/^[A-Z0-9]{2,3}\d{1,4}[A-Z]?$/.test(data?.number ?? "") ||
        !validDate(data?.date ?? "")
      )
        return result({ error: "Check your flight number and date." }, 422);
      const allowed = await database().query(
        `select 1 from travel.trips t join travel.sessions s on ${validSession} where t.id=$2 and ${canEdit}`,
        [hash, id],
      );
      if (!allowed.rowCount) return result({ error: "Trip unavailable." }, 403);
      const options = await lookup(data.date, data.number).catch(
        (error: unknown) =>
          error instanceof Error && error.name === "TimeoutError"
            ? "timeout"
            : null,
      );
      if (options === "timeout")
        return result({ error: "Flight search timed out." }, 504);
      return options
        ? result({ options })
        : result({ error: "Flight search is unavailable." }, 503);
    }
    if (id && mode === "tracks")
      return await tracks(request, hash, id, trackId);
    if (id && mode === "discussion") return await discussion(request, hash, id);
    if (id && mode === "gallery")
      return await galleryPhoto(
        hash,
        id,
        request.nextUrl.searchParams.get("photo") ?? "",
        access,
        validSession,
      );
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
    if (request.method === "POST" || request.method === "PATCH")
      return await save(request, hash, id);
    if (id && request.method === "DELETE") {
      const body = await request.json().catch(() => null);
      if (body?.leave !== true && body?.delete !== true)
        return result({ error: "Choose an action." }, 400);
      const removed = await database().query(
        body?.leave === true
          ? `delete from travel.trip_members m using travel.sessions s, travel.trips t where ${validSession} and m.user_id=s.user_id and m.trip_id=$2 and t.id=m.trip_id and t.owner_id<>s.user_id`
          : `delete from travel.trips t using travel.sessions s where ${validSession} and t.owner_id=s.user_id and t.id=$2`,
        [hash, id],
      );
      return removed.rowCount
        ? result({ ok: true })
        : result({ error: "Trip unavailable." }, 404);
    }
    const read = (legacy: boolean) =>
      database().query(
        `select t.id,coalesce(t.city,'') as city,coalesce(t.country,'') as country,t.destinations,t.start_date::text as "startDate",t.end_date::text as "endDate",
 t.time_zone as "timeZone",coalesce(t.cover_emoji,'') as emoji,t.cover_image is not null as "hasImage",
 t.owner_id=s.user_id as owned,
 ${
   id
     ? legacy
       ? `true as "maintenance",
 coalesce((select json_agg(${trackJSON} order by x.local_date,x.starts_at nulls last,x.created_at,x.id)
 from (select old.id,old.version,old.kind,old.title,old.status,old.local_date,old.end_date,
 old.starts_at,old.ends_at,old.time_zone,old.end_time_zone,old.created_at,old.location,
 old.airline,old.flight_number,old.departure_airport,old.arrival_airport,old.notes,old.bring,
 extras.*,coalesce(to_jsonb(old)->>'planning_state','itinerary') as planning_state
 from travel.trip_tracks old cross join lateral jsonb_to_record(to_jsonb(old)) as extras(
 hotel_rest boolean,sort_key double precision,time_band text,saved_schedule jsonb,
 estimated_duration_minutes integer,activity_type text,google_place_id text)
 where old.trip_id=t.id) x),'[]') as tracks,`
       : `${galleryIndex} as gallery,
 (select count(*)::int from travel.threads h where h.trip_id=t.id and h.resolution is null) as "openCount",
 ${canEdit} as "canEditTracks",
 coalesce((select json_agg(${trackJSON} order by x.local_date,x.starts_at nulls last,x.created_at,x.id) from travel.trip_tracks x where x.trip_id=t.id),'[]') as tracks,`
     : ""
 }

 array_prepend(owner.display_name,array(
   select u.display_name from travel.trip_members m join travel.users u on u.id=m.user_id
   where m.trip_id=t.id and u.id<>t.owner_id order by u.display_name)) as travelers
 from travel.trips t join travel.users owner on owner.id=t.owner_id join travel.sessions s on ${validSession}
 where ${access} and ($2::uuid is null or t.id=$2) order by t.start_date,t.id`,
        [hash, id ?? null],
      );
    // Retry only missing relations/columns on detail reads. Both paths share
    // the same session and membership checks. Never retry a mutation here.
    const { rows } = await read(false).catch((error: unknown) => {
      if (
        !id ||
        !(error instanceof Error) ||
        !("code" in error) ||
        (error.code !== "42703" && error.code !== "42P01")
      )
        throw error;
      console.warn("Trip detail schema incomplete", error.code);
      return read(true);
    });
    if (id && !rows.length) return result({ error: "Trip unavailable." }, 404);
    return withSession(result(id ? rows[0] : { trips: rows }), token);
  } catch {
    return result({ error: "Trips are unavailable. Please try again." }, 503);
  }
}
