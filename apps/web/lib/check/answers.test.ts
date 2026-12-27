import { expect, test } from "vitest";
import {
  change,
  firstProblem,
  noAnswers,
  type Answers,
  type Relationship,
} from "./answers";

const relationships = [null, "self", "minor", "adult", "passed"] as const;
const every: Answers[] = relationships.flatMap((relationship) =>
  [false, true].flatMap((guardian) =>
    [false, true].map((agreement) => ({
      ...noAnswers,
      relationship,
      guardian,
      agreement,
    })),
  ),
);

test("S2.3 nothing is chosen or ticked at first", () => {
  expect(noAnswers).toEqual({
    relationship: null,
    guardian: false,
    agreement: false,
    moment: null,
  });
});

test("S2.4 S2.5 S2.7 S2.8 only complete answers go through, out of all 20", () => {
  const complete = every.filter((answers) => !firstProblem(answers));
  expect(every).toHaveLength(20);
  expect(complete).toHaveLength(7);
  expect(complete).toMatchObject([
    { relationship: "self", guardian: false, agreement: true },
    { relationship: "self", guardian: true, agreement: true },
    { relationship: "minor", guardian: true, agreement: true },
    { relationship: "adult", guardian: false, agreement: true },
    { relationship: "adult", guardian: true, agreement: true },
    { relationship: "passed", guardian: false, agreement: true },
    { relationship: "passed", guardian: true, agreement: true },
  ]);
});

test("S2.4 S2.5 S2.7 the first thing missing is named, from the top of the screen", () => {
  const child: Answers = { ...noAnswers, relationship: "minor" };
  expect(firstProblem(noAnswers)).toBe("relationship");
  expect(firstProblem({ ...noAnswers, agreement: true })).toBe("relationship");
  expect(firstProblem(child)).toBe("guardian");
  expect(firstProblem({ ...child, agreement: true })).toBe("guardian");
  expect(firstProblem({ ...child, guardian: true })).toBe("agreement");
});

test.each<Relationship>(["self", "adult", "passed"])(
  "S2.6 changing from a child's bill to %s and back removes the confirmation",
  (other) => {
    const child = change(noAnswers, { relationship: "minor" });
    const confirmed = change(child, { guardian: true, agreement: true });
    expect(confirmed.guardian).toBe(true);
    const away = change(confirmed, { relationship: other });
    expect(away.guardian).toBe(false);
    const back = change(away, { relationship: "minor" });
    expect(back).toMatchObject({
      relationship: "minor",
      guardian: false,
      agreement: true,
    });
  },
);
