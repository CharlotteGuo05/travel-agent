import { useId } from "react";
import { isSingleEmoji } from "../../features/me/profile";
export function EmojiPicker({
  value: custom,
  onChange: chooseEmoji,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const help = useId();
  const invalidEmoji = custom !== "" && !isSingleEmoji(custom);
  return (
    <>
      <div className="mt-3 grid grid-cols-6 gap-1">
        {["🐼", "🐈", "🦊", "🌸", "🍒", "🌎"].map((icon) => (
          <button
            key={icon}
            type="button"
            aria-label={icon}
            aria-pressed={custom === icon}
            onClick={() => chooseEmoji(icon)}
            className="glass-pill min-h-11 rounded-xl border border-line text-2xl aria-pressed:border-accent aria-pressed:bg-mint"
          >
            {icon}
          </button>
        ))}
      </div>
      <label className="mt-3 flex items-center justify-between gap-2 text-sm font-medium">
        Custom emoji
        <input
          aria-invalid={invalidEmoji}
          aria-describedby={help}
          autoComplete="off"
          maxLength={64}
          className="min-h-12 w-24 rounded-xl border border-line px-2 text-center text-2xl font-normal"
          placeholder="＋"
          value={custom}
          onFocus={(e) => e.target.select()}
          onChange={(e) => chooseEmoji(e.target.value.trim())}
        />
      </label>
      <p id={help} className="mt-1 text-label text-muted" aria-live="polite">
        {invalidEmoji
          ? "Enter just one emoji, without text."
          : "Type or paste one emoji from your keyboard."}
      </p>
    </>
  );
}
