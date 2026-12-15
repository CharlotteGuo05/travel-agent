import type { ComponentProps, ReactNode } from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { Check, Clock3 } from "lucide-react";

const button = cva(
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold motion-safe:transition-colors disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "sky-action",
        secondary: "glass-pill text-ink",
        icon: "size-11 p-0 glass-pill text-ink",
      },
    },
    defaultVariants: { variant: "primary" },
  },
);

export function Button({
  variant,
  className,
  asChild = false,
  type = "button",
  ...props
}: ComponentProps<"button"> &
  VariantProps<typeof button> & { asChild?: boolean }) {
  const Element = asChild ? Slot : "button";
  return (
    <Element
      {...(!asChild && { type })}
      className={twMerge(button({ variant }), className)}
      {...props}
    />
  );
}

export function Card({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={twMerge("glass-widget min-w-0 rounded-card p-4", className)}
      {...props}
    />
  );
}

export function Pill({
  children,
  tone = "positive",
}: {
  children: ReactNode;
  tone?: "positive" | "neutral" | "countdown" | "booked" | "pending";
}) {
  return (
    <span
      className={clsx(
        "glass-pill inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold",
        tone !== "positive" && tone !== "neutral"
          ? tone
          : tone === "positive"
            ? "bg-neutral-pill text-ink"
            : "bg-neutral-pill text-muted",
      )}
    >
      {children}
    </span>
  );
}

export function StatusPill({ status }: { status: "Booked" | "Pending" }) {
  const booked = status === "Booked";
  return (
    <Pill tone={booked ? "booked" : "pending"}>
      {booked ? <Check size={14} /> : <Clock3 size={14} />}
      {status}
    </Pill>
  );
}
