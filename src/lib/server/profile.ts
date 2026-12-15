import "server-only";
import { database } from "./database";
import { isAvatar, parseProfile } from "../../features/me/profile";

export function publicProfile(user: {
  display_name: string;
  avatar_path: string | null;
}) {
  return {
    displayName: user.display_name,
    avatar: isAvatar(user.avatar_path) ? user.avatar_path : "Initials",
  };
}

export async function updateProfile(hash: Buffer, input: unknown) {
  const profile = parseProfile(input);
  if (!profile) return null;
  const {
    rows: [user],
  } = await database().query(
    `update travel.users u set display_name=$2,avatar_path=$3
from travel.sessions s where s.user_id=u.id and s.token_hash=$1
and s.revoked_at is null and s.expires_at>now()
returning u.display_name,u.avatar_path`,
    [
      hash,
      profile.displayName,
      profile.avatar === "Initials" ? null : profile.avatar,
    ],
  );
  return user ? publicProfile(user) : undefined;
}

export async function listMyTrips(hash: Buffer) {
  const {
    rows: [account],
  } = await database().query(
    `select coalesce(json_agg(summary order by summary."startDate",summary.id)
filter (where summary.id is not null),'[]') as trips
from travel.sessions s
left join lateral (
  select t.id,t.city,t.country,t.start_date::text as "startDate",
         t.end_date::text as "endDate",t.owner_id=s.user_id as owned
  from travel.trips t
  where t.owner_id=s.user_id or exists (
    select 1 from travel.trip_members m where m.trip_id=t.id and m.user_id=s.user_id
  )
) summary on true
where s.token_hash=$1 and s.revoked_at is null and s.expires_at>now()
group by s.user_id`,
    [hash],
  );
  return account;
}
