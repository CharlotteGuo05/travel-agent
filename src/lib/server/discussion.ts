import "server-only";
import type { NextRequest } from "next/server";
import { database } from "./database";
import { result } from "./auth";

const member = `with actor as (
 select s.user_id, t.id, t.owner_id=s.user_id as owner, (s.user_id=t.owner_id or m.role='editor') as editor
 from travel.sessions s join travel.trips t on t.id=$2
 left join travel.trip_members m on m.trip_id=t.id and m.user_id=s.user_id
 where s.token_hash=$1 and s.revoked_at is null and s.expires_at>now()
 and (t.owner_id=s.user_id or m.user_id is not null)
)`;

export async function discussion(
  request: NextRequest,
  hash: Buffer,
  id: string,
) {
  const args = [hash, id];
  if (request.method === "GET") {
    const { rows } = await database().query(
      member +
        `
select a.editor,coalesce((select json_agg(items order by items.activity desc) from (
 select h.id,h.body,h.created_at as created,h.resolution,h.resolved_at as resolved,
 greatest(h.created_at,h.resolved_at,(select max(r.created_at) from travel.replies r where r.thread_id=h.id)) as activity,
 u.display_name as author,h.author_id=a.user_id or a.owner as deletable,h.author_id=a.user_id or a.editor as manage,
 v.display_name as resolver,h.track_id as track,
 coalesce((select json_agg(json_build_object('id',r.id,'deletable',r.author_id=a.user_id or a.owner,'author',w.display_name,'body',r.body,'created',r.created_at) order by r.created_at)
 from travel.replies r join travel.users w on w.id=r.author_id where r.thread_id=h.id),'[]') as replies
 from travel.threads h join travel.users u on u.id=h.author_id left join travel.users v on v.id=h.resolved_by
 where h.trip_id=a.id) items),'[]') as threads from actor a`,
      args,
    );
    return rows.length
      ? result(rows[0])
      : result({ error: "Trip unavailable." }, 404);
  }
  const data = await request.json().catch(() => null);
  const body = typeof data?.body === "string" ? data.body.trim() : "";
  const uuid = (v: unknown) =>
    typeof v === "string" &&
    /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
  const action = data?.action;
  const invalid = () =>
    result({ error: "Check your comment and try again." }, 422);
  if (action === "note" || action === "reply") {
    if (!body || body.length > 4000) return invalid();
    if (action === "note") {
      const r = await database().query(
        member +
          " insert into travel.threads(trip_id,author_id,body) select id,user_id,$3 from actor",
        [...args, body],
      );
      return r.rowCount
        ? result({ ok: true }, 201)
        : result({ error: "Trip unavailable." }, 404);
    }
    if (!uuid(data.thread)) return invalid();
    const r = await database().query(
      member +
        `, target as (select h.id,a.user_id from travel.threads h join actor a on h.trip_id=a.id where h.id=$3 and h.resolution is null for update of h)
 insert into travel.replies(thread_id,author_id,body) select id,user_id,$4 from target`,
      [...args, data.thread, body],
    );
    if (r.rowCount) return result({ ok: true }, 201);
  } else if (action === "delete" || action === "deleteReply") {
    if (!uuid(data.thread) || (action === "deleteReply" && !uuid(data.reply)))
      return invalid();
    const removed =
      action === "deleteReply"
        ? await database().query(
            member +
              `
        delete from travel.replies r using travel.threads h, actor a
        where h.trip_id=a.id and h.id=$3 and r.thread_id=h.id and r.id=$4
        and (a.owner or r.author_id=a.user_id)`,
            [...args, data.thread, data.reply],
          )
        : await database().query(
            member +
              `
        delete from travel.threads h using actor a
        where h.trip_id=a.id and h.id=$3 and (a.owner or h.author_id=a.user_id)`,
            [...args, data.thread],
          );
    if (removed.rowCount) return result({ ok: true });
  } else {
    if (!uuid(data?.thread) || !["resolved", "reopen"].includes(action))
      return invalid();

    const r = await database().query(
      member +
        `
 update travel.threads h set resolution=nullif($4::text,'reopen'),
 resolved_at=case when $4='reopen' then null else now() end,
 resolved_by=case when $4='reopen' then null else a.user_id end,track_id=null
 from actor a where h.trip_id=a.id and h.id=$3
 and (h.resolution is not null)=($4='reopen')
 and (a.editor or h.author_id=a.user_id)`,
      [...args, data.thread, action],
    );
    if (r.rowCount) return result({ ok: true });
  }
  return result(
    {
      error:
        "This discussion changed or is unavailable. Check the latest replies.",
    },
    409,
  );
}
