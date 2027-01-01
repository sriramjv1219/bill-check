"use client";

import { type BillRecord, type PaperInput } from "@bill-check/core";
import { savingWords } from "@bill-check/core/saving-words";
import { fitsARecord } from "@bill-check/core/record-types";
import { paperWords } from "@bill-check/core/papers";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { Feedback } from "./feedback";
import { Info } from "./info";
import { Problems } from "./problems";
import { check } from "./use-check";

const words = paperWords.leaving;

/** F6 S74: "Before you go". F7 S76: where a copy can be saved, it also asks, and leads on to that question. */
export function Leaving({
  input,
  bill,
}: {
  input: PaperInput;
  bill: BillRecord;
}) {
  const { downloaded } = bill;
  const { result } = input;
  // F7 Q4, Q9: assumed.
  // S78.5: and not for a check whose copy was deleted.
  const offers =
    process.env.SAVING === "on" &&
    !!result &&
    // And not for a bill that is too large to be saved.
    fitsARecord(result.checkBill.lines.length, result.findings.length) &&
    bill.copy?.state !== "deleted";
  return (
    <Screen
      heading={words.heading}
      selectOnLoad
      step={5}
      onBack={() => void check.openPaper("papers")}
      actions={
        offers ? (
          <Button size="touch" onClick={() => void check.openPaper("save")}>
            {savingWords.leaving.next}
          </Button>
        ) : (
          <Button size="touch" onClick={() => void check.finish()}>
            {words.finish}
          </Button>
        )
      }
    >
      <Problems />
      {downloaded ? (
        <p>{words.downloaded}</p>
      ) : (
        <Info heading={words.nothing}>
          <p>{words.erased}</p>
          <Button
            size="touch"
            variant="outline"
            className="border-input"
            onClick={() => void check.openPaper("papers")}
          >
            {words.go}
          </Button>
        </Info>
      )}
      {offers && <Feedback input={input} bill={bill} />}
    </Screen>
  );
}
