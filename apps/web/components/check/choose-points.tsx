"use client";

import { useId } from "react";
import {
  checkScreen,
  markKeys,
  rupees,
  markOf,
  sentencesOf,
  titleOf,
  type Mark,
  type PaperInput,
} from "@bill-check/core";

import { willAsk, paperWords, sayPapers } from "@bill-check/core/papers";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { Tags } from "./finding";
import { Row } from "./overview";
import { Problems } from "./problems";
import { check } from "./use-check";

const words = paperWords.choose;

/** F6 S66: every point with "Will ask" and "Not pursuing". Nothing is chosen in advance. */
export function ChoosePoints({ input }: { input: PaperInput }) {
  // A key of a point has a space, which an id must not have.
  const id = useId();
  const { findings = [], checkBill } = input.result ?? {};
  return (
    <Screen
      heading={words.heading}
      selectOnLoad
      step={4}
      onBack={() => void check.leavePapers()}
      actions={
        <>
          <p role="status">{sayPapers.willAsk(willAsk(input).length)}</p>
          <Button size="touch" onClick={() => void check.openPaper("papers")}>
            {words.done}
          </Button>
        </>
      }
    >
      <Problems />
      <p>{words.text}</p>
      <ul className="grid gap-3">
        {findings.map((finding, i) => {
          const mark = markOf(input.marks, finding);
          const choice = (value: Mark, label: string) => (
            <Button
              size="touch"
              variant={mark === value ? "default" : "outline"}
              // No fade: halfway through it the words are too faint to read.
              className="border-input transition-none"
              aria-pressed={mark === value}
              aria-describedby={`${id}-${i}`}
              // A second tap takes the mark away.
              onClick={() =>
                void check.mark(
                  markKeys(finding),
                  mark === value ? null : value,
                )
              }
            >
              {mark === value && <span aria-hidden>✓&nbsp;</span>}
              {label}
            </Button>
          );
          return (
            <li key={finding.key} className="grid gap-2 rounded-lg border p-4">
              <Tags finding={finding} />
              <div id={`${id}-${i}`} className="grid gap-1">
                <Row strong label={titleOf(finding, checkBill!)}>
                  {finding.atStakePaise !== 0 && rupees(finding.atStakePaise)}
                </Row>
                <p className="wrap-anywhere">{sentencesOf(finding)[0]}</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {choice("ask", checkScreen.willAsk)}
                {choice("not_pursuing", checkScreen.notPursuing)}
              </div>
            </li>
          );
        })}
      </ul>
    </Screen>
  );
}
