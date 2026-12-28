import { expect, test } from "vitest";
import { readSaved, type Saved } from "./saved";

const good: Saved = {
  version: 1,
  screen: "moment",
  answers: {
    relationship: "minor",
    guardian: true,
    agreement: true,
    moment: null,
  },
};

test("S6.4 a saved check is recognised, and nothing else in it is kept", () => {
  expect(readSaved({ ...good, extra: 1 })).toEqual(good);
});

test("S7.6 Consent and Add the bill are recognised too", () => {
  const answers = { ...good.answers, moment: "paid" };
  for (const screen of ["consent", "upload"])
    expect(readSaved({ ...good, screen, answers })).toMatchObject({ screen });
});

test("S7.6 on Consent the answers may be incomplete, because the family is changing them", () => {
  for (const change of [{ guardian: false }, { agreement: false }]) {
    const answers = { ...good.answers, ...change };
    expect(readSaved({ ...good, screen: "consent", answers })).toMatchObject({
      answers,
    });
  }
});

test.each<[string, unknown]>([
  ["nothing", null],
  ["text", "moment"],
  ["another version", { ...good, version: 2 }],
  ["an unknown screen", { ...good, screen: "report" }],
  ["no answers", { ...good, answers: undefined }],
  [
    "an unknown relationship",
    { ...good, answers: { ...good.answers, relationship: "friend" } },
  ],
  ["a wrong type", { ...good, answers: { ...good.answers, guardian: "yes" } }],
  [
    "a child's bill without a guardian",
    { ...good, answers: { ...good.answers, guardian: false } },
  ],
  ["no agreement", { ...good, answers: { ...good.answers, agreement: false } }],
  ["an unknown moment", { ...good, answers: { ...good.answers, moment: "" } }],
  ["Add the bill without a moment", { ...good, screen: "upload" }],
])("S2.9 %s is refused", (_, value) => {
  expect(readSaved(value)).toBeNull();
});
