import { existsSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { answers, billPath } from "./bills";
import { loadReadings, readersNow } from "./readings";

const problems = [
  "missing-numbered",
  "missing-rows",
  "missing-silent",
  "repeated",
  "order-numbered",
  "order-rows",
  "order-unknown",
  "two-bills",
  "two-bills-restart",
  "three-bills",
  "summary",
  "not-a-bill",
];
const lookAlikes = [
  "complete",
  "look-order",
  "look-interim-number",
  "look-misread-number",
  "look-receipts",
  "look-same-number",
  "look-annexure-unnumbered",
  "look-no-rate",
  "look-front-summary",
  "look-annexure",
  "look-same-days",
];

describe("S65.1 the made-up bills of F4", () => {
  const keys = answers("pages");

  test("every page problem and look-alike is there, as PDF and as photos", () => {
    expect(keys.map(({ bill }) => bill).sort()).toEqual(
      [...problems, ...lookAlikes]
        .flatMap((name) => [`${name}-pdf`, `${name}-photo`])
        .sort(),
    );
  });

  test("every file is there, and every photo has been read", () => {
    const { readers, pages: read } = loadReadings("pages");
    expect(readers).toEqual(readersNow());
    for (const key of keys)
      for (const file of key.files) {
        expect(existsSync(billPath(file)), file).toBe(true);
        if (key.kind !== "pdf") expect(read.has(file), file).toBe(true);
      }
  });
});
