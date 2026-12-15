export const avatars = [
  "Initials",
  "Plane",
  "Sailboat",
  "Mountain",
  "Sun",
  "Palm",
] as const;
export type AvatarName = (typeof avatars)[number];
export type Profile = { displayName: string; avatar: AvatarName };
export type TripSummary = {
  id: string;
  city: string;
  country: string;
  startDate: string;
  endDate: string;
  owned: boolean;
};

export function isAvatar(value: unknown): value is AvatarName {
  return avatars.some((name) => name === value);
}

export function parseProfile(input: unknown): Profile | null {
  if (
    !input ||
    typeof input !== "object" ||
    !("displayName" in input) ||
    !("avatar" in input) ||
    Object.keys(input).length !== 2 ||
    typeof input.displayName !== "string" ||
    !isAvatar(input.avatar)
  )
    return null;
  const displayName = input.displayName.trim();
  if (!displayName || displayName.length > 40 || /\p{Cc}/u.test(displayName))
    return null;
  return { displayName, avatar: input.avatar };
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return [parts[0], ...(parts.length > 1 ? [parts[parts.length - 1]] : [])]
    .map((p) => Array.from(p)[0])
    .join("")
    .toUpperCase();
}
