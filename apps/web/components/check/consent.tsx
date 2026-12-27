"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { wording } from "@bill-check/core";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { Relationship } from "@/lib/check/answers";
import type { State } from "@/lib/check/check";
import { check, useCheck } from "./use-check";

type Field = NonNullable<State["problem"]>["field"];

const words = wording.consent;
const sentences: Record<Field, string> = {
  ...words.problems,
  erase: wording.notErased,
  failed: wording.failed.heading,
};
const relationships = Object.entries(words.relationships) as [
  Relationship,
  string,
][];

export function Consent() {
  const { answers, problem, notice } = useCheck();
  const id = useId();
  const fields = useRef<Partial<Record<Field, HTMLElement | null>>>({});

  // Select the field to put right, if there is one, with its message in view.
  useEffect(() => {
    if (!problem) return;
    fields.current[problem.field]?.focus({ preventScroll: true });
    document
      .getElementById(`${id}-${problem.field}`)
      ?.scrollIntoView({ block: "center" });
  }, [problem, id]);

  // Consent may already be open and scrolled down when its notice appears.
  useEffect(() => {
    if (notice)
      document.getElementById(`${id}-notice`)?.scrollIntoView({
        block: "center",
      });
  }, [notice, id]);

  const message = (field: Field) =>
    problem?.field === field && (
      <p id={`${id}-${field}`} role="alert" className="font-semibold">
        {sentences[field]}
      </p>
    );
  const refused = (field: Field) =>
    problem?.field === field
      ? ({
          "aria-invalid": true,
          "aria-describedby": `${id}-${field}`,
        } as const)
      : {};

  return (
    <Screen
      heading={words.heading}
      selectOnLoad
      step={1}
      actions={
        <>
          <Button size="touch" onClick={check.agree}>
            {words.agree}
          </Button>
          <Button size="touch" variant="outline" onClick={check.decline}>
            {words.decline}
          </Button>
        </>
      }
    >
      {notice && (
        <p id={`${id}-notice`} role="alert" className="font-semibold">
          {wording[notice]}
        </p>
      )}
      <section className="grid gap-2">
        <h2 className="text-lg font-semibold">{words.handlingHeading}</h2>
        <ul className="grid list-disc gap-1.5 pl-5">
          {words.handling.map((sentence) => (
            <li key={sentence}>{sentence}</li>
          ))}
        </ul>
      </section>

      <section className="rounded-lg bg-muted px-4 py-3">
        <h2 className="font-semibold">{words.limitsHeading}</h2>
        <p>{words.limits}</p>
      </section>

      <section className="grid gap-2">
        <h2 id={`${id}-question`} className="text-lg font-semibold">
          {words.question}
        </h2>
        {message("relationship")}
        <RadioGroup
          aria-labelledby={`${id}-question`}
          aria-required
          value={answers.relationship}
          onValueChange={(relationship) =>
            check.answer({ relationship: relationship as Relationship })
          }
          {...refused("relationship")}
        >
          {relationships.map(([value, label], index) => (
            <Choice key={value} label={label}>
              <RadioGroupItem
                className="mt-0.5 size-5"
                value={value}
                ref={(element) => {
                  if (index === 0) fields.current.relationship = element;
                }}
              />
            </Choice>
          ))}
        </RadioGroup>

        {answers.relationship === "minor" && (
          <>
            {message("guardian")}
            <Choice label={words.guardian}>
              <Checkbox
                className="mt-0.5 size-5"
                checked={answers.guardian}
                onCheckedChange={(guardian) => check.answer({ guardian })}
                ref={(element) => {
                  fields.current.guardian = element;
                }}
                {...refused("guardian")}
              />
            </Choice>
          </>
        )}
      </section>

      <section className="grid gap-2">
        {message("agreement")}
        <Choice label={words.agreement}>
          <Checkbox
            className="mt-0.5 size-5"
            checked={answers.agreement}
            onCheckedChange={(agreement) => check.answer({ agreement })}
            ref={(element) => {
              fields.current.agreement = element;
            }}
            {...refused("agreement")}
          />
        </Choice>
      </section>
      {message("lock")}
      {message("erase")}
      {message("failed")}
    </Screen>
  );
}

/** A radio button or tick box with its sentence. The whole row can be tapped. */
function Choice({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-lg border border-input px-4 py-3">
      {children}
      <span>{label}</span>
    </label>
  );
}
