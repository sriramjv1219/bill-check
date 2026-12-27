"use client";

import { CheckIcon } from "lucide-react";
import { wording } from "@bill-check/core";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import type { Moment as Choice } from "@/lib/check/answers";
import { check, useCheck } from "./use-check";

const { heading, headingAfterDeath, effect, choices } = wording.moment;

export function Moment() {
  const { answers, problem } = useCheck();
  return (
    <Screen
      heading={answers.relationship === "passed" ? headingAfterDeath : heading}
      selectOnLoad
    >
      <p>{effect}</p>
      {problem && (
        <p role="alert" className="font-semibold">
          {wording.failed.heading}
        </p>
      )}
      <div className="grid gap-2">
        {(Object.entries(choices) as [Choice, string][]).map(
          ([moment, label]) => {
            const chosen = answers.moment === moment;
            return (
              <Button
                key={moment}
                size="touch"
                variant="outline"
                className="border-input"
                aria-pressed={chosen}
                onClick={() => check.choose(moment)}
              >
                {/* Shown when the family comes back to this screen. */}
                {chosen && <CheckIcon aria-hidden className="mr-2 size-5" />}
                {label}
              </Button>
            );
          },
        )}
      </div>
    </Screen>
  );
}
