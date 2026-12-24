import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Images,
  X,
  MountainSnow,
} from "lucide-react";
import type { Trip } from "./model";
import { Hero } from "./hero";

function Photo({ src, label }: { src: string; label: string }) {
  const [failed, setFailed] = useState(false);
  return failed ? (
    <span className="text-xs">Photo unavailable</span>
  ) : (
    <Image
      src={src}
      alt={label}
      unoptimized
      fill
      className="object-cover"
      onError={() => setFailed(true)}
    />
  );
}
export function Gallery({
  trip,
  change,
}: {
  trip: Trip & { photo?: File };
  change: (emoji: string, photo?: File) => void;
}) {
  const gallery = trip.gallery ?? [];
  const [index, setIndex] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const touch = useRef(0);
  const [blob, setBlob] = useState("");
  const file = trip.photo;
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const frame = requestAnimationFrame(() => setBlob(url));
    return () => {
      cancelAnimationFrame(frame);
      URL.revokeObjectURL(url);
    };
  }, [file]);
  const base = "/api/trips/" + trip.id;
  const cover = trip.hasImage ? base + "/cover" : undefined;
  const selected = index
    ? base + "/gallery?photo=" + gallery[index - 1]
    : file
      ? blob
      : cover;
  function move(delta: number) {
    setIndex(
      (old) => (old + delta + gallery.length + 1) % (gallery.length + 1),
    );
  }
  function view(i: number) {
    setIndex(i);
    dialog.current?.showModal();
  }
  return (
    <>
      <div
        className={
          "relative grid w-full gap-1 overflow-hidden rounded-3xl " +
          (file || cover || gallery.length
            ? "h-48 sm:h-64 "
            : "h-28 sm:h-36 ") +
          (gallery.length ? "grid-cols-[2fr_1fr]" : "grid-cols-1")
        }
      >
        <Hero
          editable={!trip.maintenance && (trip.owned || !!trip.canEditTracks)}
          emoji={trip.emoji}
          image={file ?? cover}
          change={change}
        />
        {!!gallery.length && (
          <div
            className={
              "grid min-h-0 gap-1 " +
              (gallery.length > 1 ? "grid-rows-[1fr_2fr]" : "")
            }
          >
            {gallery.slice(0, 2).map((photo, i) => (
              <button
                key={photo}
                className="relative grid place-items-center bg-canvas"
                onClick={() => view(i + 1)}
              >
                <Photo
                  src={base + "/gallery?photo=" + photo}
                  label={"Trip photo " + (i + 1)}
                />
              </button>
            ))}
          </div>
        )}
        {(gallery.length > 0 || trip.hasImage) && (
          <button
            onClick={() => view(0)}
            className={
              "glass absolute bottom-3 flex min-h-11 items-center gap-1 rounded-full px-3 text-xs font-semibold " +
              (gallery.length ? "right-3" : "left-3")
            }
          >
            <Images size={14} />
            View all
          </button>
        )}
      </div>
      <dialog
        ref={dialog}
        aria-label="Cover gallery"
        className="fixed m-auto w-full max-w-3xl rounded-2xl bg-black text-white backdrop:bg-black/80"
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") move(-1);
          if (e.key === "ArrowRight") move(1);
        }}
      >
        <div
          className="relative grid h-[65dvh] place-items-center text-7xl"
          onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
          onTouchEnd={(e) => {
            const dx = e.changedTouches[0].clientX - touch.current;
            if (Math.abs(dx) > 40) move(dx < 0 ? 1 : -1);
          }}
        >
          {selected ? (
            <Image
              key={selected}
              fill
              className="object-contain"
              unoptimized
              src={selected}
              alt={index ? "Trip photo " + index : "Full cover"}
            />
          ) : (
            trip.emoji || <MountainSnow size={72} />
          )}
        </div>
        <div className="flex items-center justify-center gap-5 p-2">
          <button
            aria-label="Close gallery"
            className="absolute top-2 right-2 rounded-full bg-black/60 p-3"
            onClick={() => dialog.current?.close()}
          >
            <X />
          </button>
          {!!gallery.length && (
            <button
              aria-label="Previous photo"
              className="p-3"
              onClick={() => move(-1)}
            >
              <ChevronLeft />
            </button>
          )}
          <span>
            {index + 1} / {gallery.length + 1}
          </span>
          {!!gallery.length && (
            <button
              aria-label="Next photo"
              className="p-3"
              onClick={() => move(1)}
            >
              <ChevronRight />
            </button>
          )}
        </div>
      </dialog>
    </>
  );
}
