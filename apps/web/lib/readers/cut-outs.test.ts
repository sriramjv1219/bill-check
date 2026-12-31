import { cutOutOf, judge, newBill } from "@bill-check/core";
import { items } from "@bill-check/core/items";
import { expect, test } from "vitest";
import {
  match,
  middleOf,
  photoKeys,
  readPhotos,
} from "@/lib/test-tools/photo-bills";
import { photoRecord } from "@/lib/test-tools/settled-photos";

// What the cut-outs of the made-up photos hold, against where the answer keys say that each line is printed.

const pages = (["60", "more", "photos"] as const).flatMap((set) => {
  const all = readPhotos(set);
  return photoKeys(set).flatMap((key) => {
    const own = all.filter((page) => page.key.bill === key.bill);
    const records = own.map(({ reading }, i) => photoRecord(i + 1, reading));
    const seen = judge(newBill("test"), records, items)!.seen!;
    return own.map((page, i) => ({
      page,
      record: records[i]!,
      seen: seen[i]!,
      lines: match(page).flatMap(([line, row]) =>
        row && line.top !== undefined && line.bottom !== undefined
          ? [{ line, id: `${i + 1}.p${page.reading.rows.indexOf(row)}` }]
          : [],
      ),
    }));
  });
});

test("S49.7 a rows cut-out holds its row and the three on each side, for each row of each photo", () => {
  let all = 0;
  const wrong: string[] = [];
  for (const { page, record, seen, lines } of pages) {
    // On a tilted photo the box of the key is around a slanted line, so it is far taller than the line. The letters
    // take up at most 70% of the distance between two lines.
    const gaps = lines
      .slice(1)
      .map(({ line }, i) => middleOf(line) - middleOf(lines[i]!.line))
      .sort((a, b) => a - b);
    const half = 0.35 * (gaps[Math.floor(gaps.length / 2)] ?? 1);
    for (const [i, { line, id }] of lines.entries()) {
      all++;
      const { parts, around } = cutOutOf(
        seen,
        record,
        { want: "rows", ids: [id] },
        items,
      );
      const isIn = (one: typeof line) =>
        parts!.some(
          ({ top, bottom }) =>
            top <= middleOf(one) - half && bottom >= middleOf(one) + half,
        );
      const near = lines.slice(Math.max(0, i - 3), i + 4);
      if (
        !near.every((one) => isIn(one.line) && around.includes(one.id)) ||
        // A picture of the whole page would hold them too.
        around.length > 7
      )
        wrong.push(`${page.file} line ${line.no}`);
    }
  }
  expect(all).toBeGreaterThan(5000);
  expect((100 * (all - wrong.length)) / all).toBeGreaterThan(98);
  expect(wrong).toEqual([]);
});

test("S49.10 no rows or totals cut-out holds the top of the page with the patient's details", () => {
  for (const { page, record, seen } of pages) {
    const patient = [
      ...page.seen.paddle.words,
      ...page.seen.tesseract.words,
    ].filter(
      ({ text, top }) =>
        /patient|uhid|admission|discharge/i.test(text) &&
        top < (seen.rows[0]?.top ?? 100),
    );
    const wants = [
      { want: "rows" as const, ids: seen.rows.slice(0, 1).map(({ id }) => id) },
      ...seen.totals.map(({ id }) => ({ want: "totals" as const, ids: [id] })),
    ];
    for (const one of wants) {
      if (!one.ids.length) continue;
      const { parts } = cutOutOf(seen, record, one, items);
      for (const { top, bottom, text } of patient)
        expect(
          parts!.some(
            (part) => (top + bottom) / 2 > part.top && top < part.bottom,
          ),
          `${page.file} ${one.want} ${one.ids} ${JSON.stringify([parts, top, bottom, text])}`,
        ).toBe(false);
    }
  }
});

test("S49.8 a dates cut-out holds both stay dates, and a totals cut-out its total", () => {
  let dates = 0;
  for (const { page, record, seen } of pages) {
    const { words } = page.seen.paddle;
    const isIn = (
      parts: { top: number; bottom: number }[],
      at: { top: number; bottom: number },
    ) =>
      parts.some(({ top, bottom }) => {
        const middle = (at.top + at.bottom) / 2;
        return middle > top && middle < bottom;
      });
    for (const total of seen.totals) {
      const { parts, around } = cutOutOf(
        seen,
        record,
        { want: "totals", ids: [total.id] },
        items,
      );
      expect(around).toContain(total.id);
      expect(isIn(parts!, total as { top: number; bottom: number })).toBe(true);
    }
    if (!seen.admitted.value) continue;
    dates++;
    const { parts } = cutOutOf(
      seen,
      record,
      { want: "dates", ids: ["stay"] },
      items,
    );
    for (const label of words.filter(({ text }) =>
      /^(admi|disch)[a-z]*(ion|ed|arge)/i.test(text),
    ))
      if (label.top < 25)
        expect(isIn(parts!, label), `${page.file} ${label.text}`).toBe(true);
  }
  expect(dates).toBeGreaterThan(30);
});

test("S49.11 a request names the items, and never a figure that was read", () => {
  for (const { record, seen } of pages) {
    const figures = new Set(
      seen.rows.flatMap(({ figures: { rate, mrp, amount } }) =>
        [rate, mrp, amount].flatMap((figure) =>
          typeof figure?.value === "number" ? [figure.value] : [],
        ),
      ),
    );
    const { items: names } = cutOutOf(
      seen,
      record,
      { want: "rows", ids: seen.rows.map(({ id }) => id) },
      items,
    );
    for (const name of names) {
      expect(name).not.toMatch(/\d{2}-\d{2}-\d{2,4}/);
      for (const word of name.match(/\d[\d,]*\.\d{2}\b/g) ?? [])
        expect(
          figures.has(Math.round(Number(word.replaceAll(",", "")) * 100)),
          name,
        ).toBe(false);
    }
  }
});
