import { shownName } from "@bill-check/core";
import { expect, test } from "vitest";
import { isPrinted } from "@/lib/test-tools/bills";
import {
  match,
  readPhotos,
  styleOf,
  votesOf,
  wanted,
} from "@/lib/test-tools/photo-bills";

// How often the two photo readers are wrong, on every made-up photo. The simulation of F5 uses the same figures.

const all = [
  ...readPhotos("60"),
  ...readPhotos("more"),
  ...readPhotos("photos"),
];
const photoSets = new Set(readPhotos("photos").map(({ key }) => key.bill));
const styles = Map.groupBy(all, ({ key }) => styleOf(key));
const fields = ["qty", "rate", "amount", "mrp", "from", "to"] as const;
const readers = ["paddle", "tesseract"] as const;

type Count = { wrong: number; empty: number };
const count = () => {
  const table: Record<string, string> = {};
  const both: Record<string, string[]> = {};
  for (const [style, pages] of styles) {
    for (const field of fields) {
      const printed = pages
        .filter(({ key }) => isPrinted(key, field))
        .flatMap(match)
        .filter(([line]) => wanted(line)[field] !== null);
      const seen = Object.fromEntries(
        readers.map((reader) => [reader, { wrong: 0, empty: 0 }]),
      ) as Record<(typeof readers)[number], Count>;
      for (const [line, row] of printed) {
        const want = wanted(line)[field];
        const values = readers.map(
          (reader) =>
            (row &&
              votesOf(row, field).find((vote) => vote.reader === reader)
                ?.value) ??
            null,
        );
        readers.forEach((reader, i) => {
          if (values[i] === null) seen[reader].empty++;
          else if (values[i] !== want) seen[reader].wrong++;
        });
        if (values[0] !== null && values[0] === values[1] && values[0] !== want)
          (both[`${style} ${field}`] ??= []).push(
            `line ${line.no}: ${want} read as ${values[0]}`,
          );
      }
      const { paddle, tesseract } = seen;
      if (paddle.wrong + paddle.empty + tesseract.wrong + tesseract.empty)
        table[`${style} ${field}`] =
          `of ${printed.length}: ${paddle.wrong}/${paddle.empty} and ${tesseract.wrong}/${tesseract.empty}`;
    }
  }
  return { table, both };
};
const { table, both } = count();

test("S54.2 no wrong figure is agreed on by both readers, for any field and page style", () => {
  expect(both).toEqual({});
});

test("S54.3 every hard page style has its own bill and readings", () => {
  expect([...styles].map(([style, pages]) => `${style}: ${pages.length}`))
    .toMatchInlineSnapshot(`
      [
        "good-photo: 145",
        "poor-photo: 78",
        "dot-matrix-photo: 1",
        "faint-photo: 1",
        "hindi-rows-photo: 1",
        "no-rate-column-photo: 1",
        "only-a-grand-total-photo: 1",
        "ruled-table-photo: 1",
        "sideways-left-photo: 1",
        "sideways-photo: 1",
        "summary-page-photo: 1",
        "upside-down-photo: 1",
        "fresh good-photo: 8",
        "fresh poor-photo: 4",
        "names-on-two-lines-photo: 1",
        "shaded-rows-photo: 1",
        "small-print-photo: 1",
        "stamp-over-figures-photo: 1",
      ]
    `);
});

/** Wrong/empty for the first reader, then for the second. A change of the readers or rules that moves one shows here. */
test("S54.2 what each reader gets wrong", () => {
  expect(table).toMatchInlineSnapshot(`
    {
      "dot-matrix-photo amount": "of 18: 0/0 and 1/3",
      "dot-matrix-photo from": "of 18: 0/0 and 2/4",
      "dot-matrix-photo qty": "of 18: 0/0 and 1/4",
      "dot-matrix-photo rate": "of 18: 0/0 and 3/3",
      "dot-matrix-photo to": "of 18: 0/0 and 3/4",
      "faint-photo qty": "of 14: 0/1 and 0/1",
      "faint-photo to": "of 14: 0/0 and 0/2",
      "fresh good-photo mrp": "of 37: 0/0 and 0/1",
      "fresh good-photo qty": "of 160: 0/0 and 0/2",
      "fresh poor-photo amount": "of 80: 0/0 and 0/2",
      "fresh poor-photo qty": "of 80: 0/3 and 0/4",
      "fresh poor-photo rate": "of 80: 0/0 and 0/2",
      "fresh poor-photo to": "of 80: 0/0 and 0/4",
      "good-photo amount": "of 4250: 0/0 and 8/15",
      "good-photo from": "of 4250: 0/21 and 9/1",
      "good-photo mrp": "of 2182: 0/0 and 6/19",
      "good-photo qty": "of 4250: 1/15 and 15/14",
      "good-photo rate": "of 4250: 0/0 and 5/8",
      "good-photo to": "of 4250: 0/28 and 23/5",
      "poor-photo amount": "of 2365: 0/0 and 12/141",
      "poor-photo from": "of 2365: 0/165 and 9/120",
      "poor-photo mrp": "of 1249: 0/3 and 47/188",
      "poor-photo qty": "of 2365: 4/14 and 12/175",
      "poor-photo rate": "of 2365: 0/0 and 11/124",
      "poor-photo to": "of 2365: 0/166 and 9/132",
      "ruled-table-photo amount": "of 32: 0/0 and 2/5",
      "ruled-table-photo mrp": "of 32: 0/0 and 0/3",
      "ruled-table-photo qty": "of 32: 0/0 and 1/1",
      "ruled-table-photo rate": "of 32: 0/0 and 0/3",
      "sideways-left-photo qty": "of 6: 0/2 and 0/0",
      "sideways-photo qty": "of 6: 0/2 and 0/0",
      "small-print-photo from": "of 26: 0/0 and 0/1",
      "small-print-photo to": "of 26: 0/0 and 0/2",
      "stamp-over-figures-photo amount": "of 14: 0/0 and 1/0",
      "stamp-over-figures-photo rate": "of 14: 1/1 and 0/2",
    }
  `);
});

test("S54.2 S54.3 no wrong total is agreed on by both readers, on any page style", () => {
  const wrong = all.flatMap(({ file, key, reading }) => {
    const { receipts = [], ...totals } = key.totals;
    const printed = new Set(
      [
        ...Object.values(key.subtotals),
        ...Object.values(totals),
        ...receipts.map(({ amount }) => amount),
      ].map((paise) => Math.abs(paise as number)),
    );
    return reading.totals.flatMap(({ clear, name, votes }) =>
      clear && !printed.has(Math.abs(votes[0]!.value!))
        ? [`${file} ${name}: ${votes[0]!.value}`]
        : [],
    );
  });
  expect(wrong).toEqual([]);
});

const letters = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

/** How many letters of two names differ. */
function apart(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const now = [i];
    for (let j = 1; j <= b.length; j++)
      now.push(
        Math.min(
          row[j]! + 1,
          now[j - 1]! + 1,
          row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
        ),
      );
    row = now;
  }
  return row[b.length]!;
}

test("S54.3 for each new page style: the lines whose quantity, rate and amount both readers agree on, and the rows", () => {
  const found = [...styles].flatMap(([style, pages]) => {
    if (!pages.some(({ key }) => photoSets.has(key.bill))) return [];
    const lines = pages.flatMap(match);
    const agreed = lines.filter(([, row]) =>
      (["qty", "rate", "amount"] as const).every((name) =>
        row?.clear.includes(name),
      ),
    );
    const rows = pages.reduce(
      (sum, { reading }) => sum + reading.rows.length,
      0,
    );
    const missed = lines.filter(([, row]) => !row).length;
    let another = 0;
    let numbered = 0;
    for (const [line, row] of lines) {
      if (!row) continue;
      const name = letters(shownName(row));
      const own = apart(name, letters(line.item));
      const withNumber = apart(name, letters(`${line.no}${line.item}`));
      // One wrong letter in ten is still the name. A word too many, or a second line that is missing, is more.
      if (Math.min(own, withNumber) > Math.floor(name.length / 10)) another++;
      else if (withNumber < own) numbered++;
    }
    return [
      `${style}: ${agreed.length} of ${lines.length}, ${missed} missed, ${rows - lines.length + missed} not printed, ${another} with another name, ${numbered} with the row number in the name`,
    ];
  });
  expect(found).toMatchInlineSnapshot(`
    [
      "fresh good-photo: 160 of 160, 0 missed, 0 not printed, 0 with another name, 0 with the row number in the name",
      "fresh poor-photo: 76 of 80, 0 missed, 0 not printed, 0 with another name, 8 with the row number in the name",
      "names-on-two-lines-photo: 14 of 14, 0 missed, 0 not printed, 0 with another name, 0 with the row number in the name",
      "shaded-rows-photo: 14 of 14, 0 missed, 0 not printed, 0 with another name, 0 with the row number in the name",
      "small-print-photo: 26 of 26, 0 missed, 0 not printed, 0 with another name, 0 with the row number in the name",
      "stamp-over-figures-photo: 12 of 14, 0 missed, 0 not printed, 0 with another name, 0 with the row number in the name",
    ]
  `);
});

test("S54.3 on a page with table lines, 1 and 7 are not taken for each other by both readers", () => {
  const pages = styles.get("ruled-table-photo")!;
  const swapped = { paddle: 0, tesseract: 0, both: 0 };
  let digits = 0;
  for (const [line, row] of pages.flatMap(match))
    for (const field of ["qty", "rate", "amount", "mrp"] as const) {
      const want = String(wanted(line)[field] ?? "");
      digits += want.match(/[17]/g)?.length ?? 0;
      const isSwapped = readers.map((reader) => {
        const own = String(
          votesOf(row!, field).find((vote) => vote.reader === reader)?.value ??
            want,
        );
        return (
          own !== want && own.replaceAll("7", "1") === want.replaceAll("7", "1")
        );
      });
      readers.forEach((reader, i) => {
        if (isSwapped[i]) swapped[reader]++;
      });
      if (isSwapped.every(Boolean)) swapped.both++;
    }
  expect({ digits, ...swapped }).toMatchInlineSnapshot(`
    {
      "both": 0,
      "digits": 93,
      "paddle": 0,
      "tesseract": 0,
    }
  `);
});
