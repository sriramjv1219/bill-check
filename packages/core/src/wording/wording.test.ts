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
