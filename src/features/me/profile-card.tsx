"use client";
import { useState } from "react";
import {
  MountainSnow,
  Plane,
  Sailboat,
  Sun,
  TreePalm,
  Pencil,
} from "lucide-react";
import { Button } from "../../components/ui/primitives";
import { BottomSheet } from "../../components/ui/sheet";
import {
  avatars,
  initials,
  isPreset,
  isSingleEmoji,
  parseProfile,
  type Profile,
} from "./profile";

const icons = { Plane, Sailboat, Mountain: MountainSnow, Sun, Palm: TreePalm };
function Avatar({ profile }: { profile: Profile }) {
  if (profile.avatar === "Initials")
    return <span>{initials(profile.displayName) || "?"}</span>;
  if (!isPreset(profile.avatar))
    return <span className="text-3xl font-normal">{profile.avatar}</span>;
  const Icon = icons[profile.avatar];
  return <Icon aria-hidden size={25} />;
}

export function ProfileCard({
  profile,
  onSave,
  onExpired,
}: {
  profile: Profile;
  onSave: (value: Profile) => void;
  onExpired: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(profile);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [custom, setCustom] = useState("");
  const invalidEmoji = custom !== "" && !isSingleEmoji(custom);
  const valid = invalidEmoji ? null : parseProfile(draft);
  function chooseEmoji(value: string) {
    setCustom(value);
    setError("");
    setDraft({ ...draft, avatar: isSingleEmoji(value) ? value : "Initials" });
  }
  async function save() {
    if (!valid || saving) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(valid),
      });
      if (response.status === 401) {
        onExpired();
        return;
      }
      const data = await response.json();
      if (!response.ok) {
        setError(data.error);
        return;
      }
      onSave(data);
      setOpen(false);
    } catch {
      setError("Couldn’t save your profile. Try again.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="flex items-center gap-3 border-b border-line pb-3">
      <div
        role="img"
        aria-label={profile.avatar + " avatar"}
        className="grid size-16 shrink-0 place-items-center rounded-full bg-mint text-xl font-bold text-accent"
      >
        <Avatar profile={profile} />
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="text-xl font-bold wrap-anywhere">
          {profile.displayName}
        </h2>
        <p className="text-label text-muted">Signed in</p>
      </div>
      <BottomSheet
        title="Edit profile"
        description="Travel companions can see your name and avatar."
        open={open}
        onOpenChange={(next) => {
          if (saving) return;
          if (next) {
            setDraft(profile);
            setCustom(isPreset(profile.avatar) ? "" : profile.avatar);
            setError("");
          }
          setOpen(next);
        }}
        trigger={
          <Button variant="icon" aria-label="Edit profile">
            <Pencil size={17} />
          </Button>
        }
      >
        <form
          className="grid gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <label className="grid gap-2 text-sm font-semibold">
            Display name
            <input
              autoComplete="nickname"
              value={draft.displayName}
              onChange={(e) =>
                setDraft({ ...draft, displayName: e.target.value })
              }
              disabled={saving}
              required
              maxLength={40}
              className="w-full rounded-xl border border-line p-3 text-base font-normal"
            />
          </label>
          <fieldset disabled={saving}>
            <legend className="mb-2 text-sm font-semibold">Avatar</legend>
            <div className="grid grid-cols-3 gap-2">
              {avatars.map((avatar) => (
                <button
                  type="button"
                  key={avatar}
                  aria-label={avatar}
                  aria-pressed={!custom && draft.avatar === avatar}
                  onClick={() => {
                    setCustom("");
                    setError("");
                    setDraft({ ...draft, avatar });
                  }}
                  className="grid h-14 place-items-center rounded-xl border border-line font-bold text-muted aria-pressed:border-accent aria-pressed:bg-mint aria-pressed:text-accent"
                >
                  <Avatar profile={{ ...draft, avatar }} />
                </button>
              ))}
            </div>
            <div className="mt-3 grid grid-cols-6 gap-1">
              {["🐼", "🐈", "🦊", "🌸", "🍒", "🌎"].map((icon) => (
                <button
                  key={icon}
                  type="button"
                  aria-label={icon}
                  aria-pressed={custom === icon}
                  onClick={() => chooseEmoji(icon)}
                  className="min-h-11 rounded-xl border border-line text-2xl aria-pressed:border-accent aria-pressed:bg-mint"
                >
                  {icon}
                </button>
              ))}
            </div>
            <label className="mt-3 flex items-center justify-between gap-2 text-sm font-medium">
              Custom emoji
              <input
                aria-invalid={invalidEmoji}
                aria-describedby="emoji-help"
                autoComplete="off"
                maxLength={64}
                className="min-h-12 w-24 rounded-xl border border-line px-2 text-center text-2xl font-normal"
                placeholder="＋"
                value={custom}
                onFocus={(e) => e.target.select()}
                onChange={(e) => chooseEmoji(e.target.value.trim())}
              />
            </label>
            <p
              id="emoji-help"
              className="mt-1 text-label text-muted"
              aria-live="polite"
            >
              {invalidEmoji
                ? "Enter just one emoji, without text."
                : "Type or paste one emoji from your keyboard."}
            </p>
          </fieldset>
          {error && <p role="alert">{error}</p>}
          <Button disabled={!valid || saving} type="submit">
            {saving ? "Saving…" : "Save changes"}
          </Button>
        </form>
      </BottomSheet>
    </div>
  );
}
