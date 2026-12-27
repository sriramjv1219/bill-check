import { expect, test } from "vitest";
import { wording } from ".";

// Words that accuse, or that promise something. See docs/PRODUCT.md, "Never".
const blocked =
  /\b(fraud\w*|scam\w*|cheat\w*|illegal\w*|overcharg\w*|guilt\w*|refund\w*|sav(ed|ings?)\b.*₹)|!/i;

const sentences = (part: unknown): string[] =>
  typeof part === "string"
    ? [part]
    : Object.values(part as Record<string, unknown>).flatMap(sentences);

test("no sentence contains a blocked word or an exclamation mark", () => {
  const all = sentences(wording);
  expect(all.length).toBeGreaterThan(0);
  expect(all.filter((sentence) => blocked.test(sentence))).toEqual([]);
});

test("the guard catches the words it is for", () => {
  for (const bad of [
    "You were overcharged",
    "This is a scam",
    "Cheated",
    "Hurry!",
  ])
    expect(bad).toMatch(blocked);
});

// Written out again on purpose. If a sentence changes or goes missing, this fails until the
// founder has approved the new one.
test("S1.1 S1.2 Start has exactly the approved sentences", () => {
  expect(wording.start).toEqual({
    heading: "Understand a hospital bill, one line at a time",
    intro:
      "Add photos or a PDF of the bill. We read the lines, show where the money went, and suggest polite questions for the hospital.",
    points: [
      "Free, with no sign-up",
      "No name or phone number asked",
      "Your phone reads the bill first. An AI service helps only with pages or rows your phone cannot read clearly",
      "We never keep the pages on a server",
      "Your phone's copy is erased when you finish",
    ],
    limitsHeading: "What this does not do",
    limits:
      "It does not give medical or legal advice, and it cannot prove that a bill is right or wrong. It does not contact the hospital.",
    begin: "Check a bill",
  });
});
