"use client";

import { useLayoutEffect, useState } from "react";
import { wording } from "@bill-check/core";
import { DialogBox } from "./dialog-box";
import { Button } from "./ui/button";

/** A billing word in a sentence. A tap explains it. */
export function Term({ name, meaning }: { name: string; meaning: string }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  // Next.js keeps a page that the family leaves. Its open box must not come along.
  useLayoutEffect(() => close, []);

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        // The part below the text makes it 44 pixels high to tap, without moving the lines apart.
        className="relative cursor-pointer rounded-sm font-medium underline decoration-dotted underline-offset-4 outline-none after:absolute after:-inset-2.5 focus-visible:ring-3 focus-visible:ring-ring/50 forced-colors:focus-visible:outline-2 forced-colors:focus-visible:outline-solid"
        onClick={() => setOpen(true)}
      >
        {name}
      </button>
      <DialogBox open={open} onClose={close} title={name} text={meaning}>
        <Button size="touch" onClick={close}>
          {wording.close}
        </Button>
      </DialogBox>
    </>
  );
}
