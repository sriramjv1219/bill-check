"use client";

import { useId, useRef, useState } from "react";
import {
  changedIn,
  stayProblem,
  wording,
  type Bill,
  type Stay,
  type StayProblem,
} from "@bill-check/core";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { today } from "@/lib/check/today";
import { Problems } from "./problems";
import { check } from "./use-check";

const words = wording.stay;

/** "Change the hospital or dates". What is typed stays on this phone. */
export function Correct({ bill }: { bill: Bill }) {
  const id = useId();
  const fields = {
    hospital: useRef<HTMLInputElement>(null),
    admitted: useRef<HTMLInputElement>(null),
    discharged: useRef<HTMLInputElement>(null),
  };
  const [wrong, setWrong] = useState<StayProblem | null>(null);
  const [latest] = useState(() => today());

  const save = () => {
    const typed = (name: keyof Stay) =>
      fields[name].current?.value.trim() || null;
    const stay: Stay = {
      hospital: typed("hospital"),
      admitted: typed("admitted"),
      discharged: typed("discharged"),
    };
    // Half a date is given as no date. It must not be taken for one that was left empty.
    const half = (["admitted", "discharged"] as const).find(
      (name) => fields[name].current?.validity.badInput,
    );
    const problem: StayProblem | null = half
      ? { field: half, is: "date" }
      : stayProblem(stay, latest);
    setWrong(problem);
    if (problem) fields[problem.field].current?.focus();
    else void check.correct(stay, changedIn(bill, stay));
  };

  const field = (name: keyof Stay, type: "text" | "date") => (
    <div className="grid gap-2">
      <label htmlFor={`${id}-${name}`} className="font-medium">
        {words[name]}
      </label>
      {/* Above the field, where the buttons at the bottom of the screen never cover it. */}
      {wrong?.field === name && (
        <p id={`${id}-wrong`} role="alert" className="font-semibold">
          {words.problems[wrong.is]}
        </p>
      )}
      <Input
        id={`${id}-${name}`}
        ref={fields[name]}
        type={type}
        defaultValue={bill[name]?.value ?? ""}
        maxLength={type === "text" ? 200 : undefined}
        max={type === "date" ? latest : undefined}
        autoComplete="off"
        className="h-12 border-input text-base md:text-base"
        aria-invalid={wrong?.field === name || undefined}
        aria-describedby={wrong?.field === name ? `${id}-wrong` : undefined}
        onKeyDown={({ key }) => key === "Enter" && save()}
      />
    </div>
  );

  return (
    <Screen
      heading={words.heading}
      selectOnLoad
      step={3}
      onBack={check.endCorrection}
      actions={
        <>
          <Button size="touch" onClick={save}>
            {words.save}
          </Button>
          <Button size="touch" variant="outline" onClick={check.endCorrection}>
            {words.cancel}
          </Button>
        </>
      }
    >
      <Problems />
      <p>{words.text}</p>
      {/* Not in a form, so that no browser sends it anywhere. */}
      {field("hospital", "text")}
      {field("admitted", "date")}
      {field("discharged", "date")}
    </Screen>
  );
}
