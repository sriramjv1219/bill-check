"use client";

import { paperWords, wording } from "@bill-check/core";
import { Screen } from "@/components/screen";
import { Term } from "@/components/term";
import { Button } from "@/components/ui/button";
import { Problems } from "./problems";
import { check } from "./use-check";

const { heading, calm, ask, back } = wording.nothingRead;

export function NothingRead() {
  return (
    <Screen
      heading={heading}
      selectOnLoad
      step={2}
      actions={
        <>
          <Button size="touch" onClick={check.backToPages}>
            {back}
          </Button>
          {/* F6 S70.2 */}
          <Button
            size="touch"
            variant="outline"
            className="border-input"
            onClick={() => void check.openPaper("item")}
          >
            {paperWords.letter.request}
          </Button>
        </>
      }
    >
      <Problems />
      <p>{calm}</p>
      <p>
        {ask.before}
        <Term {...wording.terms.itemisedBill} />
        {ask.after}
      </p>
    </Screen>
  );
}
