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
