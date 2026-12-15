import Image from "next/image";
import { Camera, X, MountainSnow } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { isSingleEmoji } from "../me/profile";

export function Hero({
  image,
  emoji,
  editable,
  change,
}: {
  image?: File | string;
  emoji: string;
  editable: boolean;
  change: (emoji: string, file?: File) => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [typing, setTyping] = useState(false);
  const [value, setValue] = useState("");
  const last = useRef(0);
  useEffect(() => {
    if (!(image instanceof File)) return;
    const url = URL.createObjectURL(image);
    const frame = requestAnimationFrame(() => setPreview(url));
    return () => {
      cancelAnimationFrame(frame);
      URL.revokeObjectURL(url);
    };
  }, [image]);
  const src = typeof image === "string" ? image : image ? preview : "";
  function accept(raw: string) {
    const next = /^[a-z]$/.test(raw) ? raw.toUpperCase() : raw;
    setValue(next);
    if (next && !isSingleEmoji(next) && !/^[A-Z]$/.test(next)) {
      setError("Enter one emoji or capital letter.");
      return;
    }
    setError("");
    if (next || !image) change(next);
  }
  function upload() {
    setTyping(false);
    file.current?.click();
  }
  return (
    <>
      <div className="group relative grid min-h-0 place-items-center overflow-hidden sky-cover text-6xl">
        {typing ? null : src ? (
          <Image
            unoptimized
            fill
            alt="Trip cover"
            src={src}
            className="object-cover"
          />
        ) : (
          emoji || (
            <MountainSnow className="text-muted" size={54} strokeWidth={1.2} />
          )
        )}
        {editable && (
          <>
            <input
              aria-label="Cover emoji or capital letter"
              autoComplete="off"
              className={
                "absolute inset-0 size-full touch-manipulation cursor-text text-center text-6xl outline-none " +
                (typing
                  ? "bg-transparent text-ink ring-inset ring-2 ring-accent"
                  : "opacity-0")
              }
              value={typing ? value : emoji}
              onFocus={(e) => {
                setTyping(true);
                setValue(emoji);
                e.currentTarget.select();
              }}
              onClick={(e) => e.currentTarget.select()}
              onDoubleClick={upload}
              onPointerUp={(e) => {
                if (e.pointerType !== "touch") return;
                const now = Date.now();
                if (now - last.current < 350) {
                  e.preventDefault();
                  upload();
                  last.current = 0;
                } else last.current = now;
              }}
              onBlur={() => setTyping(false)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === "Escape")
                  e.currentTarget.blur();
              }}
              onChange={(e) => {
                if ((e.nativeEvent as InputEvent).isComposing)
                  setValue(e.target.value);
                else accept(e.target.value);
              }}
              onCompositionEnd={(e) => accept(e.currentTarget.value)}
            />
            <input
              hidden
              type="file"
              ref={file}
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                if (
                  f.size >= 4000000 ||
                  !["image/jpeg", "image/png", "image/webp"].includes(f.type)
                ) {
                  setError("Choose a JPEG, PNG or WebP under 4 MB.");
                  return;
                }
                setError("");
                change("", f);
              }}
            />
            <button
              aria-label="Upload cover photo"
              onClick={upload}
              className="absolute right-3 bottom-3 glass grid size-11 place-items-center rounded-full text-ink"
            >
              <Camera size={18} />
            </button>
            {image && (
              <button
                aria-label="Remove photo"
                className="absolute bottom-3 right-16 glass grid size-11 place-items-center rounded-full text-ink transition-opacity group-hover:opacity-100 focus:opacity-100 [@media(hover:hover)]:opacity-0"
                onClick={() => {
                  setError("");
                  change("");
                }}
              >
                <X size={18} />
              </button>
            )}
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-800">
          {error}
        </p>
      )}
    </>
  );
}
