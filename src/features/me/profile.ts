import type { Destination } from "../trip/places";
import emojiRegex from "emoji-regex";
export const avatars = [
  "Initials",
  "Plane",
  "Sailboat",
  "Mountain",
  "Sun",
  "Palm",
] as const;
type Emoji = string & { readonly __emoji: unique symbol };
type Preset = (typeof avatars)[number];
export type AvatarName = Preset | Emoji;

export function isPreset(value: unknown): value is Preset {
  return avatars.some((name) => name === value);
}

// Match the entire sequence, including flags, variation selectors and ZWJ joins.
const emojiPattern = new RegExp("^(?:" + emojiRegex().source + ")$");
export function isSingleEmoji(value: unknown): value is Emoji {
  return (
    typeof value === "string" &&
    value.length <= 64 &&
    !/^\p{Emoji_Modifier}$/u.test(value) &&
    emojiPattern.test(value)
  );
}
export type Profile = { displayName: string; avatar: AvatarName };
export type TripSummary = {
  id: string;
  city: string;
  country: string;
  startDate: string;
  endDate: string;
  destinations?: Destination[];
  owned: boolean;
};

export function isAvatar(value: unknown): value is AvatarName {
  return isPreset(value) || isSingleEmoji(value);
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
