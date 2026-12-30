import { firstPage, readPhotoPage } from "@bill-check/core";
import { expect, test } from "vitest";
import { match, votesOf } from "./photo-bills";
import { pagesWith, planted } from "./planted";

// Whether the planted misreads arrive where they should. What becomes of them is tested with the rules of F5.

test("every case has a name of its own", () => {
  expect(new Set(planted.map(({ id }) => id)).size).toBe(planted.length);
});

test.each(planted)("S54.1 planted: $id", (one) => {
  const { key, pages } = pagesWith(one);
  let carry = firstPage;
  const readings = pages.map((seen) => {
    const reading = readPhotoPage(seen, seen.ink, carry);
    ({ carry } = reading);
    return reading;
  });
  for (const wrong of one.phone) {
    if (!("line" in wrong)) continue;
    const { page } = key.lines.find(({ no }) => no === wrong.line)!;
    const lines = key.lines.filter((line) => line.page === page);
    const [, row] = match({ lines, reading: readings[page - 1]! }).find(
      ([line]) => line.no === wrong.line,
    )!;
    for (const reader of ["paddle", "tesseract"] as const) {
      const value = wrong[reader];
      if (value === undefined) continue;
      const vote = votesOf(row!, wrong.field).find(
        (vote) => vote.reader === reader,
      );
      const wanted =
        value === null
          ? null
          : Math.round(Number(value) * (wrong.field === "qty" ? 1000 : 100));
      expect(vote?.value ?? null, `${wrong.line} ${reader}`).toBe(wanted);
    }
  }
});
