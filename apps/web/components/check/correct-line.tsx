"use client";

import { useId, useState } from "react";
import {
  checkScreen as words,
  editFields,
  lineEdit,
  sayCheck,
  typedOf,
  type EditField,
  type Line,
  type PageRecord,
} from "@bill-check/core";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Problems } from "./problems";
import { check } from "./use-check";

/** "Correct row 14". Nothing asks the family to do this. */
export function CorrectLine({
  line,
  page,
  checkable,
  onDone,
}: {
  line: Line;
  page: PageRecord;
  /** Whether the checks run on this bill. */
  checkable: boolean;
  onDone: () => void;
}) {
  const id = useId();
  const [typed, setTyped] = useState(() => typedOf(line));
  const [wrong, setWrong] = useState<EditField | null>(null);

  const save = async () => {
    const made = lineEdit(page, line, typed);
    setWrong("wrong" in made ? made.wrong : null);
    if ("wrong" in made)
      return document.getElementById(`${id}-${made.wrong}`)?.focus();
    if (await check.saveLine(made.edit)) onDone();
  };

  return (
    <Screen
      heading={
        line.serial === null
          ? sayCheck.correctLine(line.place)
          : sayCheck.correctRow(line.serial)
      }
      selectOnLoad
      step={3}
      onBack={onDone}
      actions={
        <>
          <Button size="touch" onClick={() => void save()}>
            {checkable ? words.save : words.saveOnly}
          </Button>
          <Button size="touch" variant="outline" onClick={onDone}>
            {words.cancel}
          </Button>
        </>
      }
    >
      <Problems />
      <p>{checkable ? words.correctText : words.correctOnly}</p>
      {/* Not in a form, so that no browser sends it anywhere. */}
      {editFields.map((field) => (
        <div key={field} className="grid gap-2">
          <label htmlFor={`${id}-${field}`} className="font-medium">
            {words.fields[field]}
          </label>
          {wrong === field && (
            <p id={`${id}-wrong`} role="alert" className="font-semibold">
              {words.problems[field]}
            </p>
          )}
          <Input
            id={`${id}-${field}`}
            value={typed[field]}
            onChange={({ target }) =>
              setTyped({ ...typed, [field]: target.value })
            }
            // Not "decimal": that keyboard has no minus sign, and a return needs one.
            inputMode={
              field === "text" || line.amountPaise! < 0 ? "text" : "decimal"
            }
            maxLength={field === "text" ? 200 : 20}
            autoComplete="off"
            // Some spell checkers send what is typed away.
            spellCheck={false}
            className="h-12 border-input text-base md:text-base"
            aria-invalid={wrong === field || undefined}
            aria-describedby={wrong === field ? `${id}-wrong` : undefined}
            onKeyDown={({ key }) => key === "Enter" && void save()}
          />
        </div>
      ))}
    </Screen>
  );
}
