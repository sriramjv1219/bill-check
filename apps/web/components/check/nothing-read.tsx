"use client";

import { wording } from "@bill-check/core";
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
        <Button size="touch" onClick={check.backToPages}>
          {back}
        </Button>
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
