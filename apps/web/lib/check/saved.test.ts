import { expect, test } from "vitest";
import { newBill, newPage } from "@bill-check/core";
import { readPages, readSaved, type Saved } from "./saved";

const good: Saved = {
  version: 2,
  screen: "moment",
  answers: {
    relationship: "minor",
    guardian: true,
    agreement: true,
    moment: null,
  },
  bill: null,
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
  ["an older version", { ...good, version: 1 }],
  ["a newer version", { ...good, version: 3 }],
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
  [
    "a reading without its record",
    {
      ...good,
      screen: "reading",
      answers: { ...good.answers, moment: "paid" },
    },
  ],
])("S2.9 S27.7 %s is refused", (_, value) => {
  expect(readSaved(value)).toBeNull();
});

test("S27.1 a bill that was being read is recognised, with its pages", () => {
  const saved = {
    ...good,
    screen: "reading",
    answers: { ...good.answers, moment: "paid" },
    bill: newBill("made-up"),
  };
  expect(readSaved(saved)).toEqual(saved);
  expect(
    readSaved({ ...saved, bill: { ...saved.bill, deviceMs: "long" } }),
  ).toBeNull();
  const pages = [newPage(1, 1, "photo"), newPage(2, 3, "pdf")];
  expect(readPages(pages)).toEqual(pages);
  for (const wrong of [null, {}, { ...pages[0], results: "none" }])
    expect(readPages([pages[1], wrong])).toBeNull();
});
