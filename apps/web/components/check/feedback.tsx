"use client";

import { useId } from "react";
import {
  markKeys,
  markOf,
  titleOf,
  type BillRecord,
  type PaperInput,
} from "@bill-check/core";
import { savingWords } from "@bill-check/core/saving-words";
import { plans, ratings, type Plan } from "@bill-check/core/record-types";
import { Button } from "@/components/ui/button";
import { check } from "./use-check";

const words = savingWords.leaving;

/** One of a row of answers. Nothing is chosen in advance, and a second tap takes the answer away. */
function Choice({
  pressed,
  label,
  describedBy,
  onClick,
}: {
  pressed: boolean;
  label: string | number;
  describedBy?: string;
  onClick: () => void;
}) {
  return (
    <Button
      size="touch"
      variant={pressed ? "default" : "outline"}
      // No fade: halfway through it the words are too faint to read.
      className="min-w-12 border-input px-2 transition-none"
      aria-pressed={pressed}
      aria-describedby={describedBy}
      onClick={onClick}
    >
      {label}
    </Button>
  );
}

function Score({
  question,
  from,
  to,
  value,
  onPick,
}: {
  question: string;
  from: number;
  to: number;
  value: number | undefined;
  onPick: (value: number | undefined) => void;
}) {
  const id = useId();
  return (
    <div
      role="group"
      aria-labelledby={id}
      className="grid gap-2 rounded-lg border p-4"
    >
      <h2 id={id} className="font-semibold">
        {question}
      </h2>
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: to - from + 1 }, (_, i) => from + i).map((n) => (
          <Choice
            key={n}
            label={n}
            pressed={value === n}
            onClick={() => onPick(value === n ? undefined : n)}
          />
        ))}
      </div>
    </div>
  );
}

/** F7 S76: the optional questions of "Before you go". They stay on this phone unless the family saves a copy. */
export function Feedback({
  input,
  bill,
}: {
  input: PaperInput;
  bill: BillRecord;
}) {
  const id = useId();
  const { findings = [], checkBill } = input.result ?? {};
  const rated = bill.ratings ?? {};
  return (
    <>
      <p>{words.optional}</p>
      {!!findings.length && (
        <details className="rounded-lg border p-4">
          <summary className="min-h-6 cursor-pointer font-semibold">
            {words.rate}
          </summary>
          <ul className="mt-3 grid gap-4">
            {findings.map((finding, i) => {
              const own = markOf(rated, finding);
              return (
                <li key={finding.key} className="grid gap-2">
                  <p id={`${id}-${i}`} className="font-semibold wrap-anywhere">
                    {titleOf(finding, checkBill!)}
                  </p>
                  <div
                    role="group"
                    aria-labelledby={`${id}-${i}`}
                    className="flex flex-wrap gap-2"
                  >
                    {ratings.map((rating) => (
                      <Choice
                        key={rating}
                        label={words.ratings[rating]}
                        describedBy={`${id}-${i}`}
                        pressed={own === rating}
                        onClick={() => {
                          const next = { ...rated };
                          for (const key of markKeys(finding))
                            if (own === rating) delete next[key];
                            else next[key] = rating;
                          void check.answerFeedback({ ratings: next });
                        }}
                      />
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        </details>
      )}
      <Score
        question={words.usefulness}
        from={1}
        to={5}
        value={bill.usefulness}
        onPick={(usefulness) => void check.answerFeedback({ usefulness })}
      />
      <Score
        question={words.recommend}
        from={0}
        to={10}
        value={bill.recommend}
        onPick={(recommend) => void check.answerFeedback({ recommend })}
      />
      <label className="grid gap-1.5 font-semibold">
        {words.plan}
        <select
          className="min-h-12 w-full rounded-lg border border-input bg-background px-3 font-normal"
          value={bill.plan ?? ""}
          onChange={(event) =>
            void check.answerFeedback({
              plan: (event.target.value || undefined) as Plan | undefined,
            })
          }
        >
          <option value="">{words.choose}</option>
          {plans.map((plan) => (
            <option key={plan} value={plan}>
              {words.plans[plan]}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
