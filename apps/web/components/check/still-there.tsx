"use client";

import { usePathname } from "next/navigation";
import { wording, paperLinks } from "@bill-check/core";
import { DialogBox } from "@/components/dialog-box";
import { Button } from "@/components/ui/button";
import { isPaperScreen } from "@/lib/check/saved";
import { check, useCheck } from "./use-check";

const { heading, text, keep } = wording.idle;

/** The warning before an unused check is erased. It can open on any page. */
export function StillThere() {
  const { warning, screen, reading } = useCheck();
  // F6 S74.3: from the bill check onwards there are papers to save. Not from the first look, and not while reading.
  const onCheck = usePathname() === "/check";
  const hasPapers =
    !!reading &&
    !reading.now &&
    check.hasPapers() &&
    (isPaperScreen(screen)
      ? screen !== "papers" || !onCheck
      : screen === "first_look" &&
        (!!reading.bill.firstLookLeft ||
          reading.pages.every(({ handledAs }) => handledAs !== "photo")));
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
      {hasPapers && (
        <Button
          size="touch"
          variant="outline"
          className="border-input"
          onClick={() => {
            check.keepGoing();
            void check.goToPapers();
          }}
        >
          {paperLinks.goToPapers}
        </Button>
      )}
    </DialogBox>
  );
}
