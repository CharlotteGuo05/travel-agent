import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { listMyTrips, publicProfile, updateProfile } from "./profile";
import { database } from "./database";
import {
  decryptID,
  digest,
  encryptID,
  isToken,
  issueToken,
} from "./credentials";

const lifetime = 30 * 24 * 60 * 60;
function settings() {
  const url = new URL(process.env.APP_ORIGIN ?? "");
  const secure = url.protocol === "https:";
  if (
    !secure &&
    !(
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(url.hostname)
    )
  )
    throw new Error("HTTPS required");
  const key = process.env.USER_ID_KEY;
  if (!key || !/^[a-f0-9]{64}$/i.test(key))
    throw new Error("Missing encryption key");
  return {
    origin: url.origin,
    key: Buffer.from(key, "hex"),
    secure,
    name: secure ? "__Host-travel" : "travel_local",
  };
}
function result(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
function withSession(response: NextResponse, token: string) {
  const { name, secure } = settings();
  response.cookies.set(name, token, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure,
    maxAge: token ? lifetime : 0,
  });
  return response;
}
type Action =
  "create" | "login" | "logout" | "current" | "reveal" | "profile" | "trips";
export function handler(action: Action) {
  return async (request: NextRequest) => {
    try {
      if (
        action === "current" &&
        !request.cookies.has("__Host-travel") &&
        !request.cookies.has("travel_local")
      ) {
        return result({ error: "Signed out." }, 401);
      }
      const { origin, key, name } = settings();
      if (request.method !== "GET" && request.headers.get("origin") !== origin)
        return result({ error: "Unexpected request origin." }, 403);
      const token = request.cookies.get(name)?.value;
      const hash = isToken(token) ? digest(token) : null;
      if (action === "logout") {
        if (hash)
          await database().query(
            "update travel.sessions set revoked_at=now() where token_hash=$1 and revoked_at is null",
            [hash],
          );
        return withSession(result({ signedIn: false }), "");
      }
      if (action === "profile" || action === "trips") {
        if (!hash) return result({ error: "Signed out." }, 401);
        if (
          action === "profile" &&
          request.headers.get("content-type")?.split(";")[0] !==
            "application/json"
        )
          return result({ error: "Expected JSON." }, 415);
        const data =
          action === "trips"
            ? await listMyTrips(hash)
            : await updateProfile(hash, await request.json().catch(() => null));
        if (data === null)
          return result(
            {
              error:
                "Choose an avatar and enter a display name of 1–40 characters.",
            },
            422,
          );
        return data ? result(data) : result({ error: "Signed out." }, 401);
      }
      if (action === "current" || action === "reveal") {
        if (!hash) return result({ error: "Signed out." }, 401);
        if (action === "reveal") {
          const {
            rows: [user],
          } = await database().query(
            `select u.user_id_ciphertext, u.user_id_hash from travel.sessions s
join travel.users u on u.id=s.user_id
where s.token_hash=$1 and s.revoked_at is null and s.expires_at>now()`,
            [hash],
          );
          if (!user) return result({ error: "Signed out." }, 401);
          return result({
            userId: decryptID(user.user_id_ciphertext, user.user_id_hash, key),
          });
        }
        const {
          rows: [user],
        } = await database().query(
          `update travel.sessions s set expires_at=now()+interval '30 days'
from travel.users u where s.token_hash=$1 and s.user_id=u.id
and s.revoked_at is null and s.expires_at>now() returning u.display_name,u.avatar_path`,
          [hash],
        );
        if (!user || !token) return result({ error: "Signed out." }, 401);
        return withSession(result(publicProfile(user)), token);
      }
      if (!(await allowAttempt(request, action)))
        return result(
          { error: "Too many attempts. Try again in a minute." },
          429,
        );
      if (action === "create") return await createUser(key);

      if (!request.headers.get("content-type")?.startsWith("application/json"))
        return result({ error: "Expected JSON." }, 415);
      const input = await request.json().catch(() => null);
      const id = typeof input?.userId === "string" ? input.userId.trim() : "";
      if (isToken(id)) {
        const session = issueToken();
        const {
          rows: [user],
        } = await database().query(
          `with matched as (select id, display_name, avatar_path from travel.users where user_id_hash=$1),
created as (insert into travel.sessions (token_hash,user_id,expires_at)
select $2,id,now()+interval '30 days' from matched returning user_id)
select display_name, avatar_path from matched join created on matched.id=created.user_id`,
          [digest(id), digest(session)],
        );
        if (user) return withSession(result(publicProfile(user)), session);
      }
      return result({ error: "Check your UserID and try again." }, 401);
    } catch {
      return result(
        { error: "Sign-in service unavailable. Try again later." },
        503,
      );
    }
  };
}

async function createUser(key: Buffer) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const userId = issueToken(),
      session = issueToken();
    const inserted = await database().query(
      `with account as (
insert into travel.users (user_id_hash,user_id_ciphertext)
values ($1,$2) on conflict (user_id_hash) do nothing returning id,display_name,avatar_path), added as (
insert into travel.sessions (token_hash,user_id,expires_at)
select $3,id,now()+interval '30 days' from account returning user_id) select display_name,avatar_path from account join added on account.id=added.user_id`,
      [digest(userId), encryptID(userId, key), digest(session)],
    );
    if (inserted.rowCount)
      return withSession(
        result({ userId, ...publicProfile(inserted.rows[0]) }, 201),
        session,
      );
  }
  return result({ error: "Could not create a UserID." }, 503);
}

async function allowAttempt(request: NextRequest, action: "create" | "login") {
  // Only use platform-supplied forwarding metadata on Vercel. Local devices share one bucket.
  const source =
    (process.env.VERCEL === "1" &&
      request.headers.get("x-vercel-forwarded-for")) ||
    "local";
  const db = database();
  await db.query("delete from travel.auth_limits where expires_at<=now()");
  const { rowCount } = await db.query(
    `insert into travel.auth_limits as limits (bucket,attempts,expires_at)
values ($1,1,now()+interval '1 minute')
on conflict (bucket) do update set attempts=limits.attempts+1
where limits.attempts < $2`,
    [digest(action + ":" + source), action === "login" ? 20 : 10],
  );
  return rowCount === 1;
}
