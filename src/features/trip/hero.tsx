import Image from "next/image";
import { MountainSnow } from "lucide-react";

export function Hero({ image, emoji }: { image?: string; emoji: string }) {
  return (
    <div className="relative isolate grid h-44 place-items-center overflow-hidden rounded-3xl bg-linear-to-br from-mint via-mint to-accent/40 text-7xl sm:h-64">
      {image ? (
        <Image
          src={image}
          fill
          unoptimized
          className="object-cover"
          alt="Trip cover"
        />
      ) : (
        <>
          <div
            aria-hidden
            className="absolute -right-12 -bottom-32 -z-10 size-72 rounded-full bg-white/30"
          />
          <div
            aria-hidden
            className="absolute -top-16 -left-8 -z-10 size-48 rounded-full bg-white/40"
          />
          {emoji || (
            <MountainSnow size={64} strokeWidth={1.2} className="text-accent" />
          )}
        </>
      )}
    </div>
  );
}
