"use client";

import type { ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "./ui/dialog";

/** A question or explanation on top of a screen. Escape and a tap outside close it, like the main button. */
export function DialogBox({
  open,
  onClose,
  title,
  text,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  text?: string;
  /** The buttons, main one first. */
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto text-base sm:max-w-md forced-colors:border"
      >
        <DialogTitle className="text-xl leading-snug font-bold">
          {title}
        </DialogTitle>
        {text && (
          <DialogDescription className="text-base text-foreground">
            {text}
          </DialogDescription>
        )}
        <div className="grid gap-2">{children}</div>
      </DialogContent>
    </Dialog>
  );
}
