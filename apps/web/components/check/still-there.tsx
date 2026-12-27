"use client";

import { wording } from "@bill-check/core";
import { DialogBox } from "@/components/dialog-box";
import { Button } from "@/components/ui/button";
import { check, useCheck } from "./use-check";

const { heading, text, keep } = wording.idle;

/** The warning before an unused check is erased. It can open on any page. */
export function StillThere() {
  const { warning } = useCheck();
  return (
    <DialogBox
      open={warning}
      onClose={check.keepGoing}
      onlyButtons
      title={heading}
      text={text}
    >
      <Button size="touch" onClick={check.keepGoing}>
        {keep}
      </Button>
    </DialogBox>
  );
}
