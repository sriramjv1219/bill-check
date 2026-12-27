import { expect, test, vi } from "vitest";
import { noAnswers, type Answers } from "./answers";
import { createCheck } from "./check";

const answered = (answers: Partial<Answers>) => {
  const check = createCheck();
  check.answer(answers);
  return check;
};

test.each([
  [{}, "relationship"],
  [{ agreement: true }, "relationship"],
  [{ relationship: "minor", agreement: true }, "guardian"],
  [{ relationship: "self" }, "agreement"],
] as [Partial<Answers>, string][])(
  "S2.4 S2.5 S2.7 %j stays on Consent and names the %s",
  (answers, field) => {
    const check = answered(answers);
    check.agree();
    expect(check.getState()).toMatchObject({
      screen: "consent",
      problem: { field },
    });
  },
);

test("S2.8 a complete answer opens Moment", () => {
  const check = answered({ relationship: "adult", agreement: true });
  check.agree();
  expect(check.getState()).toMatchObject({ screen: "moment", problem: null });
});

test("a message goes away once its problem is solved, and not before", () => {
  const check = createCheck();
  check.agree();
  check.answer({ agreement: true });
  expect(check.getState().problem).toEqual({ field: "relationship" });
  check.answer({ relationship: "self" });
  expect(check.getState().problem).toBeNull();
});

test("the screen hears about each change until it stops listening", () => {
  const check = createCheck();
  const listener = vi.fn();
  const stop = check.subscribe(listener);
  check.answer({ relationship: "self" });
  expect(listener).toHaveBeenCalledTimes(1);
  stop();
  check.agree();
  expect(listener).toHaveBeenCalledTimes(1);
});

test("S3.1 S3.4 saying no forgets every answer, and the notice opens fresh", () => {
  const check = answered({ relationship: "minor", guardian: true });
  check.answer({ guardian: true, agreement: true });
  check.decline();
  expect(check.getState()).toEqual({
    screen: "declined",
    answers: noAnswers,
    problem: null,
  });
  check.begin();
  expect(check.getState()).toEqual({
    screen: "consent",
    answers: noAnswers,
    problem: null,
  });
});

test('"Check a bill" keeps an unfinished check as it is', () => {
  const check = answered({ relationship: "self", agreement: true });
  check.agree();
  check.begin();
  expect(check.getState().screen).toBe("moment");
});
