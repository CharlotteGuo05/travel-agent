import "server-only";
import type { NextRequest } from "next/server";
import type { PoolClient } from "pg";
import { result, settings } from "./auth";
import { digest, isToken, issueToken } from "./credentials";
import { database } from "./database";

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const expired = () => result({ error: "Link expired." }, 404);
const invalid = () => result({ error: "Check the requested action." }, 400);
const unavailable = () =>
  result({ error: "Could not update sharing. Try again." }, 503);
const roleOK = (v: unknown) => v === "viewer" || v === "editor";
const city = `coalesce(nullif((select string_agg(stop->>'city',' → ' order by n) from jsonb_array_elements(t.destinations) with ordinality as d(stop,n)),''),t.city,'Untitled Trip')`;

// Separate allowlist. Never select the member Track JSON, even for a signed-in owner.
export async function publicTrip(token: string) {
  if (!isToken(token)) return expired();
  try {
    const {
      rows: [trip],
    } = await database().query(
      `select t.id,${city} as city,t.start_date::text as "startDate",t.end_date::text as "endDate",t.time_zone as "timeZone",
 coalesce((select json_agg(json_build_object(
 'date',x.local_date,'endDate',x.end_date,'title',x.title,'kind',x.kind,
 'location',x.location,'departure',x.departure_airport,'arrival',x.arrival_airport,
 'time',to_char(x.starts_at at time zone x.time_zone,'HH24:MI'),
 'endTime',to_char(x.ends_at at time zone coalesce(x.end_time_zone,x.time_zone),'HH24:MI'),
 'startEpoch',extract(epoch from x.starts_at),'endEpoch',extract(epoch from x.ends_at))
 order by x.local_date,x.starts_at nulls last,x.created_at,x.id) from travel.trip_tracks x where x.trip_id=t.id),'[]') as tracks
 from travel.share_links l join travel.trips t on t.id=l.trip_id where l.token_hash=$1 and l.revoked_at is null`,
      [digest(token)],
    );
    return trip ? result(trip) : expired();
  } catch {
    return unavailable();
  }
}

async function authenticated(
  request: NextRequest,
  action: (db: PoolClient, user: string) => Promise<ReturnType<typeof result>>,
) {
  try {
    const { name, origin } = settings();
    if (request.method !== "GET" && request.headers.get("origin") !== origin)
      return result({ error: "Unexpected request origin." }, 403);
    const token = request.cookies.get(name)?.value;
    if (!isToken(token)) return result({ error: "Sign in first." }, 401);
    const db = await database().connect();
    try {
      await db.query("begin");
      const {
        rows: [actor],
      } = await db.query(
        "select user_id from travel.sessions where token_hash=$1 and revoked_at is null and expires_at>now()",
        [digest(token)],
      );
      const response = actor
        ? await action(db, actor.user_id)
        : result({ error: "Sign in first." }, 401);
      await db.query(response.ok ? "commit" : "rollback");
      return response;
    } catch (e) {
      await db.query("rollback");
      throw e;
    } finally {
      db.release();
    }
  } catch {
    return unavailable();
  }
}

type Section = "members" | "shares" | "invitations";
export function manage(section: Section) {
  return async (
    request: NextRequest,
    { params }: { params: Promise<{ tripId: string; handle?: string }> },
  ) => {
    const { tripId, handle } = await params;
    if (!uuid.test(tripId) || (handle && !uuid.test(handle))) return invalid();
    return authenticated(request, async (db, user) => {
      const { rowCount } = await db.query(
        "select id from travel.trips where id=$1 and owner_id=$2 for no key update",
        [tripId, user],
      );
      if (!rowCount)
        return result({ error: "Only the trip owner can manage access." }, 403);
      if (request.method === "GET") {
        const members = await db.query(
          `select m.handle,m.role,u.display_name as name from travel.trip_members m join travel.users u on u.id=m.user_id where m.trip_id=$1 order by u.display_name,m.handle`,
          [tripId],
        );
        const links = await db.query(
          `select handle,created_at as created,'view' as role from travel.share_links where trip_id=$1 and revoked_at is null union all select handle,created_at as created,role from travel.invitations where trip_id=$1 and revoked_at is null and used_at is null order by created desc`,
          [tripId],
        );
        return result({ members: members.rows, links: links.rows });
      }
      const role = (await request.json().catch(() => null))?.role;
      if (request.method === "POST" && section !== "members") {
        const token = issueToken();
        const view = section === "shares";
        if (!view && !roleOK(role)) return invalid();
        const {
          rows: [link],
        } = view
          ? await db.query(
              "insert into travel.share_links(trip_id,token_hash) values ($1,$2) returning handle",
              [tripId, digest(token)],
            )
          : await db.query(
              "insert into travel.invitations(trip_id,token_hash,role) values ($1,$2,$3) returning handle",
              [tripId, digest(token), role],
            );
        return result(
          { handle: link.handle, path: (view ? "/share/" : "/join/") + token },
          201,
        );
      }
      if (!handle) return invalid();
      const args = [tripId, handle];
      if (request.method === "PATCH") {
        if (section !== "members" || !roleOK(role)) return invalid();
        const changed = await db.query(
          "update travel.trip_members set role=$3 where trip_id=$1 and handle=$2 and user_id<>$4",
          [...args, role, user],
        );
        return changed.rowCount ? result({ ok: true }) : expired();
      }
      if (request.method !== "DELETE") return invalid();
      const removed =
        section === "members"
          ? await db.query(
              "delete from travel.trip_members where trip_id=$1 and handle=$2 and user_id<>$3",
              [...args, user],
            )
          : await db.query(
              section === "shares"
                ? "update travel.share_links set revoked_at=now() where trip_id=$1 and handle=$2 and revoked_at is null"
                : "update travel.invitations set revoked_at=now() where trip_id=$1 and handle=$2 and revoked_at is null and used_at is null",
              args,
            );
      return removed.rowCount ? result({ ok: true }) : expired();
    });
  };
}

export async function redeem(request: NextRequest) {
  const token = (await request.json().catch(() => null))?.token;
  if (!isToken(token)) return expired();
  return authenticated(request, async (db, user) => {
    const hash = digest(token);
    // Serialize redemptions with owner actions. A failed insert rolls back the claim.
    const {
      rows: [trip],
    } = await db.query(
      `select t.id,t.owner_id from travel.trips t join travel.invitations i on t.id=i.trip_id where i.token_hash=$1 and i.used_at is null and i.revoked_at is null for no key update of t`,
      [hash],
    );
    if (!trip) return expired();
    const {
      rows: [invite],
    } = await db.query(
      "update travel.invitations set used_at=now() where token_hash=$1 and used_at is null and revoked_at is null returning role",
      [hash],
    );
    if (!invite) return expired();
    if (trip.owner_id === user)
      return result({ error: "You own this trip." }, 409);
    const added = await db.query(
      "insert into travel.trip_members(trip_id,user_id,role) values ($1,$2,$3) on conflict(trip_id,user_id) do nothing",
      [trip.id, user, invite.role],
    );
    return added.rowCount
      ? result({ id: trip.id })
      : result({ error: "You already belong to this trip." }, 409);
  });
}

export async function invitation(token: string) {
  if (!isToken(token)) return expired();
  try {
    const {
      rows: [invite],
    } = await database().query(
      `select i.role,${city} as city,t.start_date::text as "startDate",t.end_date::text as "endDate" from travel.invitations i join travel.trips t on t.id=i.trip_id where i.token_hash=$1 and i.used_at is null and i.revoked_at is null`,
      [digest(token)],
    );
    return invite ? result(invite) : expired();
  } catch {
    return unavailable();
  }
}
