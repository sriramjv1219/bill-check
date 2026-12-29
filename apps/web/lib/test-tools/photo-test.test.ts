import { expect, test } from "vitest";
import { answer } from "./bills";
import { scorePhoto, type TestPage } from "./photo-test";
import { loadReadings } from "./readings";

// The 20 photos are for one honest test, so this uses the photos of the 60 made-up bills.

const { pages: seen } = loadReadings();
const { files, lines } = answer("bill-004");
const keys: TestPage[] = files.map((_, i) => ({
  page: i + 1,
  look: `look ${i + 1}`,
  lines: lines
    .filter(({ page }) => page === i + 1)
    .map((line) => ({ ...line, sum_wrong: false })),
}));

test("S35.8 a photo finds its page, and right figures count as right", () => {
  for (const [i, file] of files.entries()) {
    const score = scorePhoto(seen.get(file)!, keys);
    if (!keys[i]!.lines.length) continue;
    expect(score.page).toBe(i + 1);
    expect(score.found).toBe(score.lines);
    expect(score.agreedWrong).toEqual([]);
    expect(score.right.paddle).toBeGreaterThan(score.lines * 0.9);
    expect(score.right.both).toBeLessThanOrEqual(score.right.paddle);
  }
});

test("S35.8 a wrong figure on which both agree is named, and so is a line with a wrong sum", () => {
  const changed = structuredClone(keys);
  const line = changed[0]!.lines[2]!;
  line.amount += 100;
  line.sum_wrong = true;
  const score = scorePhoto(seen.get(files[0]!)!, changed);
  expect(score.agreedWrong).toEqual([
    `row ${line.no}, amount: read ${line.amount - 100}, printed ${line.amount}`,
  ]);
  expect(score.wrongSums).toHaveLength(1);
  expect(score.wrongSums[0]).toContain(`printed qty ${line.qty * 1000}`);
});

test("S35.8 a line without a row is not found, and the lines around it stay in place", () => {
  const more = structuredClone(keys);
  const { lines } = more[0]!;
  const extra = { no: 999, item: "Zzz", qty: 7, rate: 1, amount: 7, mrp: null };
  lines.splice(3, 0, { ...extra, sum_wrong: false });
  const score = scorePhoto(seen.get(files[0]!)!, more);
  expect([score.lines, score.found]).toEqual([lines.length, lines.length - 1]);
  expect(score.agreedWrong).toEqual([]);
});
