"use client";

import { useEffect, useRef, type ReactNode } from "react";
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
  onlyButtons = false,
  title,
  text,
  children,
}: {
  open: boolean;
  onClose: () => void;
  /** A tap outside does nothing, because it could come from a phone in a pocket. */
  onlyButtons?: boolean;
  title: string;
  text?: string;
  /** The buttons, main one first. */
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);

  // One box can turn into another, such as Menu into "How this works". Then the button that was pressed
  // is gone, so the new heading is selected and read out.
  const shown = useRef<string>(undefined);
  useEffect(() => {
    if (open && shown.current && shown.current !== title)
      heading.current?.focus();
    shown.current = open ? title : undefined;
  }, [open, title]);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      disablePointerDismissal={onlyButtons}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto text-base sm:max-w-md forced-colors:border">
        <DialogTitle
          ref={heading}
          tabIndex={-1}
          className="text-xl leading-snug font-bold outline-none"
        >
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
