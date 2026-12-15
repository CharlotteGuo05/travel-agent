"use client";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "./primitives";

type Props = {
  title: string;
  description: string;
  trigger: ReactNode;
  children: ReactNode;
  fill?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};
export function BottomSheet({
  trigger,
  title,
  description,
  children,
  fill = false,
  ...props
}: Props) {
  return (
    <Dialog.Root {...props}>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-20 bg-ink/25" />
        <Dialog.Content className="glass glass-sheet safe-bottom pop-in fixed inset-x-0 bottom-0 z-30 mx-auto max-h-[90dvh] max-w-lg overflow-y-auto rounded-t-3xl bg-surface shadow-xl">
          <div
            className={
              fill ? "flex h-[min(80dvh,44rem)] flex-col p-gutter" : "p-gutter"
            }
          >
            <div className="flex items-center justify-between">
              <Dialog.Title className="text-xl font-semibold">
                {title}
              </Dialog.Title>
              <Dialog.Close asChild>
                <Button aria-label="Close" variant="icon">
                  <X size={18} />
                </Button>
              </Dialog.Close>
            </div>
            <Dialog.Description className="mt-1 mb-5 text-sm text-muted">
              {description}
            </Dialog.Description>
            {children}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
