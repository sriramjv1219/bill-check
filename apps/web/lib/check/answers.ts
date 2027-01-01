import type { Moment } from "@bill-check/core";
// What a family answers before adding a bill, and the rules for a complete answer.
export type Relationship = "self" | "minor" | "adult" | "passed";

/** Where things are with the bill: still in hospital, at discharge, or already paid. */
export type { Moment };

export type Answers = {
  relationship: Relationship | null;
  /** "I am this child's parent or legal guardian." Only for a child's bill. */
  guardian: boolean;
  agreement: boolean;
  moment: Moment | null;
};

export const noAnswers: Answers = {
  relationship: null,
  guardian: false,
  agreement: false,
  moment: null,
};

/** The first thing to put right before continuing, in the order of the screen. */
export type Problem = "relationship" | "guardian" | "agreement";

export function firstProblem(answers: Answers): Problem | null {
  if (!answers.relationship) return "relationship";
  if (answers.relationship === "minor" && !answers.guardian) return "guardian";
  if (!answers.agreement) return "agreement";
  return null;
}

/** Changes some answers. A guardian's confirmation belongs to one choice, so choosing again removes it. */
export function change(answers: Answers, changes: Partial<Answers>): Answers {
  const next = { ...answers, ...changes };
  if (next.relationship !== answers.relationship) next.guardian = false;
  return next;
}
