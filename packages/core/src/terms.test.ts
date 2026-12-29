import { describe, expect, test } from "vitest";
import list from "./data/terms.json" with { type: "json" };
import { withTerms } from "./terms";

describe("S43 understand a billing word", () => {
  test("S43.1 about 40 words have one plain sentence each", () => {
    expect(list.terms.length).toBeGreaterThanOrEqual(40);
    const words = list.terms.flatMap(({ words }) => words);
    expect(new Set(words.map((word) => word.toLowerCase())).size).toBe(
      words.length,
    );
    for (const { meaning } of list.terms)
      expect(meaning).toMatch(/^[A-Z][^.!?]*\.$/);
  });

  test("S43.2 no sentence uses an insurance term or a blocked word", () => {
    const not =
      /insur|claim|cashless|co-?pay|\btpa\b|policy|premium|reimburs|fraud|scam|cheat|illegal|overcharg|guilt|refund|!/i;
    expect(list.terms.filter(({ meaning }) => not.test(meaning))).toEqual([]);
  });

  test("S43.1 a known word is found whole, and the rest of the text stays", () => {
    expect(withTerms("ICU Nursing charges")).toEqual([
      expect.objectContaining({ name: "ICU" }),
      " ",
      expect.objectContaining({ name: "Nursing" }),
      " charges",
    ]);
    expect(withTerms("Gross total")).toEqual([
      expect.objectContaining({ name: "Gross total" }),
    ]);
    expect(withTerms("Qty")).toEqual([
      expect.objectContaining({ name: "Qty" }),
    ]);
    // Inside another word, or a short name in small letters, is not the word.
    expect(withTerms("Nursingham ot")).toEqual(["Nursingham ot"]);
  });
});
