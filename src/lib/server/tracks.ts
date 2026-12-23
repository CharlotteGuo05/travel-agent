import {
  placement,
  daySignature,
  bands,
  type Target,
} from "../../features/trip/placement";
import { attachFiles } from "./booking-files";
import { filesOf } from "../../features/trip/booking";
import "server-only";
import type { NextRequest } from "next/server";
import {
  blankTrack,
  validateTrack,
  type Fields,
} from "../../features/trip/track";
import { fileLimitLabel } from "../../features/trip/booking";
import { validDate } from "../../features/trip/model";
import { validBooking, readBooking, writeBooking } from "./booking";
import { galleryIndex } from "./gallery";
import { database } from "./database";
import { result } from "./auth";

export const trackJSON = `json_build_object(
'hotelMode',case when x.hotel_rest then 'rest' else '' end,'rank',x.sort_key,'band',x.time_band,'savedDay',x.saved_schedule->>'day','startEpoch',extract(epoch from x.starts_at),'endEpoch',extract(epoch from x.ends_at),'createdEpoch',extract(epoch from x.created_at),
'id',x.id,'version',x.version,'title',x.title,'planningState',x.planning_state,'estimatedMinutes',coalesce(x.estimated_duration_minutes::text,''),'date',coalesce(x.local_date::text,''),'kind',x.kind,'status',x.status,
'activityType',coalesce(x.activity_type,''),'placeId',coalesce(x.google_place_id,''),'location',coalesce(x.location,''),'time',coalesce(to_char(x.starts_at at time zone x.time_zone,'HH24:MI'),''),
'timeZone',x.time_zone,'endDate',coalesce(x.end_date::text,''),'endTime',coalesce(to_char(x.ends_at at time zone coalesce(x.end_time_zone,x.time_zone),'HH24:MI'),''),
'endTimeZone',coalesce(x.end_time_zone,''),'notes',coalesce(x.notes,''),'bring',coalesce(x.bring,''),
'airline',coalesce(x.airline,''),'flightNumber',coalesce(x.flight_number,''),'departure',coalesce(x.departure_airport,''),'arrival',coalesce(x.arrival_airport,''))`;
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const missing = () => result({ error: "Trip Track unavailable." }, 404);
const invalid = (fields: Partial<Record<keyof Fields, string>>) =>
  result({ error: "Check the highlighted fields.", fields }, 422);

export async function tracks(
  request: NextRequest,
  hash: Buffer,
  tripId: string,
  trackId?: string,
) {
  if (trackId && !uuid.test(trackId)) return missing();
  const db = database();
  const client = await db.connect();
  async function complete(item?: unknown, code = 200) {
    const { rows } = await client.query(
      `select ${trackJSON} as item from travel.trip_tracks x where trip_id=$1 order by local_date,starts_at nulls last,created_at,id`,
      [tripId],
    );
    const {
      rows: [index],
    } = await client.query(
      `select ${galleryIndex} as gallery,t.start_date::text as "startDate",t.end_date::text as "endDate" from travel.trips t join travel.sessions s on s.token_hash=$1 where t.id=$2`,
      [hash, tripId],
    );
    return result(
      {
        item,
        gallery: index.gallery,
        dates: { startDate: index.startDate, endDate: index.endDate },
        tracks: rows.map((r) => r.item),
      },
      code,
    );
  }
  async function run() {
    const {
      rows: [access],
    } = await client.query(
      `select s.user_id,t.start_date::text as first,t.end_date::text as last,
t.owner_id=s.user_id or m.role='editor' as edit from travel.trips t
join travel.sessions s on s.token_hash=$1 and s.revoked_at is null and s.expires_at>now()
left join travel.trip_members m on m.user_id=s.user_id and m.trip_id=t.id
where t.id=$2 and (t.owner_id=s.user_id or m.user_id is not null) for no key update of t`,
      [hash, tripId],
    );
    if (!access) return missing();
    if (request.method === "GET") {
      if (trackId) {
        const found = await client.query(
          "select 1 from travel.trip_tracks where trip_id=$1 and id=$2",
          [tripId, trackId],
        );
        if (!found.rowCount) return missing();
        return result(
          await readBooking(
            client,
            trackId,
            access.user_id,
            request.nextUrl.searchParams.get("preview") === "1",
          ),
        );
      }
      const state = request.nextUrl.searchParams.get("planning_state");
      if (state !== null && !["itinerary", "wishlist"].includes(state))
        return invalid({ planningState: "Invalid planning state." });
      const day = request.nextUrl.searchParams.get("date");
      if (day !== null && !validDate(day))
        return invalid({ date: "Invalid day." });
      const { rows } = await client.query(
        `select ${trackJSON} as item from travel.trip_tracks x where trip_id=$1 and ($3::text is null or planning_state=$3) and ($2::date is null or local_date=$2 or end_date=$2) order by local_date,starts_at nulls last,created_at,id`,
        [tripId, day, state],
      );
      return result({ tracks: rows.map((r) => r.item) });
    }
    if (!access.edit)
      return result(
        { error: "Only the owner and editors can change plans." },
        403,
      );
    const data = await request.json().catch(() => null);
    const id = trackId ?? data?.id;
    if (typeof id !== "string" || !uuid.test(id))
      return result({ error: "Invalid Trip Track ID." }, 400);
    const {
      rows: [existing],
    } = await client.query(
      `select ${trackJSON} as item from travel.trip_tracks x where trip_id=$1 and id=$2 for update`,
      [tripId, id],
    );
    if (trackId) {
      if (!existing) return missing();
      if (data?.version !== existing.item.version)
        return result(
          {
            error:
              "This plan changed. Review the latest version before trying again.",
            latest: existing.item,
          },
          409,
        );
      if (request.method === "DELETE") {
        await client.query(
          "delete from travel.trip_tracks where trip_id=$1 and id=$2 and version=$3",
          [tripId, id, data.version],
        );
        return complete();
      }
    }
    async function position(target: Target) {
      const rows = await client.query(
        "select " +
          trackJSON +
          " as item from travel.trip_tracks x where trip_id=$1 and (local_date=$2 or end_date=$2)",
        [tripId, target.day],
      );
      const items = rows.rows.map((r) => r.item);
      if (data.signature !== daySignature(items, target.day)) return null;
      try {
        return placement(items, id, target);
      } catch {
        return null;
      }
    }
    if (trackId && data.move) {
      const t = existing.item;
      const target: Target = data.move;
      const conflict = () =>
        result(
          { error: "Schedule changed. Refresh before moving again." },
          409,
        );
      if (target.day === "") {
        if (t.planningState === "wishlist") return conflict();
        await client.query(
          `update travel.trip_tracks set planning_state='wishlist',
          saved_schedule=case when starts_at is not null or end_date is not null then
          jsonb_build_object('day',local_date,'end',end_date,'startAt',starts_at,'endAt',ends_at,'zone',time_zone,'endZone',end_time_zone) end,
          local_date=null,end_date=null,starts_at=null,ends_at=null,sort_key=null,time_band=null
          where trip_id=$1 and id=$2`,
          [tripId, id],
        );
      } else {
        if (
          typeof target.day !== "string" ||
          !validDate(target.day) ||
          target.day < access.first ||
          target.day > access.last ||
          (target.band && !bands.includes(target.band))
        )
          return result({ error: "Choose a day in this trip." }, 422);
        if (t.time || t.endDate)
          return result({ error: "Edit the fixed dates or times first." }, 422);
        if (t.savedDay) {
          if (target.day !== t.savedDay || target.before || target.band)
            return result(
              { error: "Restore this item on its original date first." },
              422,
            );
          const restored = await client.query(
            `update travel.trip_tracks set planning_state='itinerary',
          local_date=$3,end_date=(saved_schedule->>'end')::date,starts_at=(saved_schedule->>'startAt')::timestamptz,
          ends_at=(saved_schedule->>'endAt')::timestamptz,time_zone=saved_schedule->>'zone',end_time_zone=saved_schedule->>'endZone',saved_schedule=null
          where trip_id=$1 and id=$2 and ((saved_schedule->>'end') is null or (saved_schedule->>'end')::date between $4 and $5)`,
            [tripId, id, target.day, access.first, access.last],
          );
          if (!restored.rowCount)
            return result(
              {
                error:
                  "Extend Trip dates before restoring this stay or flight.",
              },
              422,
            );
        } else {
          const pos = await position(target);
          if (!pos) return conflict();
          await client.query(
            "update travel.trip_tracks set planning_state='itinerary',local_date=$3,sort_key=$4,time_band=$5 where trip_id=$1 and id=$2",
            [tripId, id, target.day, pos.rank, pos.band],
          );
        }
      }
      return complete();
    }
    if (data.booking !== undefined && !validBooking(data.booking))
      return result(
        {
          error: "Check your links and files. " + fileLimitLabel,
        },
        422,
      );
    const f = { ...blankTrack };
    for (const k of Object.keys(f) as (keyof Fields)[])
      f[k] = typeof data[k] === "string" ? data[k].trim() : "";
    if (data.hotelMode === undefined)
      f.hotelMode = existing?.item.hotelMode ?? "";
    if (data.planningState === undefined)
      f.planningState = existing?.item.planningState ?? "itinerary";
    if (data.estimatedMinutes === undefined)
      f.estimatedMinutes = existing?.item.estimatedMinutes ?? "";
    else if (typeof data.estimatedMinutes !== "string")
      return invalid({ estimatedMinutes: "Invalid duration." });
    if (f.kind !== "activity") f.activityType = "";
    if (!f.location) f.placeId = "";
    const flight = f.kind === "flight";
    if (!flight) {
      f.endTimeZone = f.airline = f.flightNumber = f.departure = f.arrival = "";
    }
    if (existing && trackId && existing.item.planningState !== f.planningState)
      return result({ error: "Use Move to change placement." }, 422);
    if (
      existing?.item.savedDay &&
      flight &&
      (!f.airline || !f.flightNumber || !f.departure || !f.arrival)
    )
      return result(
        {
          error: "Restore this flight before changing required flight details.",
        },
        422,
      );
    const issues = validateTrack(
      Object.assign({}, f, { rank: existing?.item.rank }),
    );
    if (Object.keys(issues).length) return invalid(issues);
    if (existing && !trackId) {
      if (
        Object.keys(f).every((k) => existing.item[k] === f[k as keyof Fields])
      )
        return complete(existing.item);
      return result(
        {
          error:
            "The first request already saved this plan. Review it before editing.",
          latest: existing.item,
        },
        409,
      );
    }
    const {
      rows: [times],
    } = await client.query(
      `with local as (select $1::date+$2::time as a,$3::date+$4::time as b)
select (a at time zone $5) at time zone $5 <> a as gap,
(b at time zone $6) at time zone $6 <> b as endgap,
(a at time zone $5)>=(b at time zone $6) as reversed from local`,
      [
        f.date || null,
        f.time || null,
        f.endDate || f.date || null,
        f.endTime || null,
        f.timeZone,
        f.endTimeZone || f.timeZone,
      ],
    );
    if (times.gap) return invalid({ time: "This local time does not exist." });
    if (times.endgap)
      return invalid({ endTime: "This local time does not exist." });
    if (times.reversed)
      return invalid({
        endTime: "Arrival or end must be after the start across time zones.",
      });
    // The parent row is locked. Extend it before the track date trigger runs.
    const days = [f.date, f.endDate || f.date].sort();
    if (
      f.planningState === "itinerary" &&
      (days[0] < access.first || days[1] > access.last)
    ) {
      await client.query(
        `update travel.trips set start_date=least(start_date,$2::date),
         end_date=greatest(end_date,$3::date) where id=$1`,
        [tripId, ...days],
      );
    }
    const keepOrder = existing && existing.item.date === f.date && !f.time;
    let order = keepOrder ? existing.item.rank : null,
      band = keepOrder ? existing.item.band : null;
    if (
      !trackId &&
      data.insert &&
      !f.time &&
      f.date &&
      data.insert.day === f.date
    ) {
      const pos = await position(data.insert);
      if (!pos)
        return result(
          { error: "Insertion point changed. Refresh and try again." },
          409,
        );
      order = pos.rank;
      band = pos.band;
    }
    const columns =
      "kind,title,status,local_date,end_date,time_zone,end_time_zone,location,notes,bring,airline,flight_number,departure_airport,arrival_airport,starts_at,ends_at,activity_type,google_place_id,planning_state,estimated_duration_minutes,sort_key,time_band,hotel_rest";
    const values = `$3,$4,$5,$6::date,$7::date,$8,$9,$10,$11,$12,$13,$14,$15,$16,($6::date+$17::time) at time zone $8,(coalesce($7::date,$6::date)+$18::time) at time zone coalesce($9,$8),$19,$20,$21,$22::integer,$23,$24,$25`;
    const params = [
      tripId,
      id,
      f.kind,
      f.title,
      f.status,
      f.date || null,
      f.endDate || null,
      f.timeZone,
      f.endTimeZone || null,
      f.location || null,
      f.notes || null,
      f.bring || null,
      f.airline || null,
      f.flightNumber || null,
      f.departure || null,
      f.arrival || null,
      f.time || null,
      f.endTime || null,
      f.activityType || null,
      f.placeId || null,
      f.planningState,
      f.estimatedMinutes || null,
      order,
      band,
      f.hotelMode === "rest",
    ];
    const {
      rows: [saved],
    } = await client.query(
      trackId
        ? `update travel.trip_tracks as x set (${columns})=(${values}) where trip_id=$1 and id=$2 and version=$26 returning ${trackJSON} as item`
        : `insert into travel.trip_tracks as x (trip_id,id,${columns}) values ($1,$2,${values}) returning ${trackJSON} as item`,
      trackId ? [...params, data.version] : params,
    );
    if (
      data.booking !== undefined &&
      !(await attachFiles(
        client,
        tripId,
        saved.item.id,
        access.user_id,
        filesOf(data.booking),
      ))
    )
      return result(
        { error: "Attachment unavailable. Select the files again." },
        422,
      );
    if (data.booking !== undefined)
      await writeBooking(client, saved.item.id, access.user_id, data.booking);
    return complete(saved.item, trackId ? 200 : 201);
  }
  try {
    await client.query("begin");
    const response = await run();
    await client.query(response.ok ? "commit" : "rollback");
    return response;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}
