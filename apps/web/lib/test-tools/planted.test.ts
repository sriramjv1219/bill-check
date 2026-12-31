import { firstPage, readPhotoPage } from "@bill-check/core";
import { expect, test } from "vitest";
import { match, votesOf } from "./photo-bills";
import { pagesWith, planted, printedTotal } from "./planted";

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
  // Exactly the totals that the case names are misread, and by the readers that it says.
  const planned = one.phone.flatMap((wrong) =>
    "total" in wrong
      ? [{ paise: Math.abs(printedTotal(key, wrong.total)), both: wrong.both }]
      : [],
  );
  for (const paise of [
    ...Object.values(key.subtotals),
    ...Object.entries(key.totals).flatMap(([name, value]) =>
      name === "discount_percent" || typeof value !== "number" || !value
        ? []
        : [value],
    ),
  ].map(Math.abs)) {
    const plan = planned.find((one) => one.paise === paise);
    const has = (reader: string) =>
      readings.some(({ totals }) =>
        totals.some(({ votes }) =>
          votes.some(
            (vote) =>
              vote.reader === reader && Math.abs(vote.value ?? 0) === paise,
          ),
        ),
      );
    expect(has("paddle"), `${paise} for paddle`).toBe(!plan?.both);
    expect(has("tesseract"), `${paise} for tesseract`).toBe(!plan);
  }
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
