import {
  isTrusted,
  readPhotoPage,
  firstPage,
  settleBill,
  type SeenPage,
} from "@bill-check/core";
import { seenOf } from "@bill-check/core/made-up-photo";
import { describe, expect, test } from "vitest";
import { answers, isPrinted } from "@/lib/test-tools/bills";
import {
  match,
  photoKeys,
  readPhotos,
  styleOf,
  wanted,
} from "@/lib/test-tools/photo-bills";
import { pagesWith, planted } from "@/lib/test-tools/planted";
import { settledPhotos } from "@/lib/test-tools/settled-photos";

// What the rules of F5 trust on every made-up photo, with only the readers of the phone.

const three = ["qty", "rate", "amount"] as const;

/** What a rule changed, and what it took out. */
const changesOf = (pages: SeenPage[]) =>
  pages.flatMap(({ number, rows, totals, removed }) => [
    ...rows.flatMap(({ id, section, figures: { amount } }) =>
      amount?.readAs !== undefined || section.readAs !== undefined ? [id] : [],
    ),
    ...totals.flatMap(({ id, figure }) =>
      figure.readAs === undefined ? [] : [id],
    ),
    ...removed.map((above) => `${number} without the row below ${above}`),
  ]);

const bills = (["60", "more", "photos"] as const).flatMap((set) => {
  const pages = readPhotos(set);
  return photoKeys(set).map((key) => {
    const own = pages.filter((page) => page.key.bill === key.bill);
    return {
      key,
      own,
      settled: settledPhotos(own.map((page) => page.reading)),
    };
  });
});

test("S54.1 no wrong figure is trusted, and no money rule changes a bill that was read right", () => {
  const wrong = bills.flatMap(({ key, own, settled }) =>
    own.flatMap((page, i) =>
      match(page).flatMap(([line, row]) => {
        const at = row ? page.reading.rows.indexOf(row) : -1;
        const seen = settled[i]!.rows.find(
          ({ id }) => id === `${i + 1}.p${at}`,
        );
        return (
          ["qty", "rate", "amount", "mrp", "from", "to"] as const
        ).flatMap((name) => {
          const figure =
            name === "from" || name === "to"
              ? seen?.[name]
              : seen?.figures[name];
          return isTrusted(figure) &&
            isPrinted(key, name) &&
            figure!.value !== wanted(line)[name]
            ? [`${page.file} line ${line.no} ${name}: ${figure!.value}`]
            : [];
        });
      }),
    ),
  );
  expect(wrong).toEqual([]);
  expect(bills.flatMap(({ settled }) => changesOf(settled))).toEqual([]);
});

test("S54.1 S54.3 lines whose quantity, rate and amount are trusted on the phone, in %", () => {
  const styles = Map.groupBy(bills, ({ key }) => styleOf(key));
  const share = (of: typeof bills) => {
    const lines = of.flatMap(({ own, settled }) =>
      own.flatMap((page, i) =>
        match(page).map(([, row]) => {
          const at = row ? page.reading.rows.indexOf(row) : -1;
          return settled[i]!.rows.find(({ id }) => id === `${i + 1}.p${at}`);
        }),
      ),
    );
    const sure = lines.filter(
      (row) => row && three.every((name) => isTrusted(row.figures[name])),
    );
    return lines.length ? (100 * sure.length) / lines.length : null;
  };
  // The design's figures, less 2 points.
  expect(share(styles.get("good-photo")!)).toBeGreaterThan(98.1 - 2);
  expect(share(styles.get("poor-photo")!)).toBeGreaterThan(82.2 - 2);
  expect(
    Object.fromEntries(
      [...styles].map(([style, of]) => [style, share(of)?.toFixed(1)]),
    ),
  ).toMatchInlineSnapshot(`
    {
      "dot-matrix-photo": "61.1",
      "faint-photo": "100.0",
      "fresh good-photo": "100.0",
      "fresh poor-photo": "100.0",
      "good-photo": "99.5",
      "hindi-rows-photo": "100.0",
      "names-on-two-lines-photo": "100.0",
      "no-rate-column-photo": "0.0",
      "only-a-grand-total-photo": "100.0",
      "poor-photo": "98.1",
      "ruled-table-photo": "90.6",
      "shaded-rows-photo": "100.0",
      "sideways-left-photo": "100.0",
      "sideways-photo": "100.0",
      "small-print-photo": "100.0",
      "stamp-over-figures-photo": "85.7",
      "summary-page-photo": undefined,
      "upside-down-photo": "100.0",
    }
  `);
});

test("S48.6 on all 60 bills, read without a mistake, no money rule changes anything", () => {
  const changed = answers("60").flatMap((key) => {
    const pages = Array.from({ length: key.pages }, (_, i) => {
      const lines = key.lines.filter(({ page }) => page === i + 1);
      const isLast = i + 1 === key.pages;
      const { receipts = [], ...totals } = key.totals;
      const names = {
        gross: "gross",
        discount: "discount",
        net: "net",
        advance_credited: "credited",
        balance: "balance",
      } as const;
      return {
        percent: totals.discount_percent
          ? String(totals.discount_percent)
          : undefined,
        rows: lines.map((line) => ({
          name: line.item,
          section: line.section,
          serial: line.no,
          from: line.date,
          qty: line.qty,
          rate: line.rate / 100,
          mrp: line.mrp === null ? null : line.mrp / 100,
          amount: line.amount / 100,
        })),
        totals: [
          ...Object.entries(key.subtotals).flatMap(([of, paise]) =>
            key.lines.findLast(({ section }) => section === of)?.page === i + 1
              ? [{ name: "subtotal" as const, of, value: paise / 100 }]
              : [],
          ),
          ...(isLast
            ? [
                ...Object.entries(names).flatMap(([from, name]) =>
                  totals[from]
                    ? [{ name, value: (totals[from] as number) / 100 }]
                    : [],
                ),
                ...receipts.map(({ no, amount }) => ({
                  name: "receipt" as const,
                  of: no,
                  value: amount / 100,
                })),
              ]
            : []),
        ],
      };
    });
    return changesOf(settleBill(seenOf(pages))).map(
      (change) => `${key.bill}: ${change}`,
    );
  });
  expect(changed).toEqual([]);
});

describe("S48.1 planted misreads that both readers make, before any AI", () => {
  const cases = planted.filter(
    ({ expect: { changed, changedTotals } }) => changed ?? changedTotals,
  );
  // With a mistake of AI too, nothing can be said before it is asked.
  test.each(cases.filter(({ ai }) => !ai.length))("$id", (one) => {
    const { pages, key } = pagesWith(one);
    let carry = firstPage;
    const settled = settledPhotos(
      pages.map((seen) => {
        const reading = readPhotoPage(seen, seen.ink, carry);
        ({ carry } = reading);
        return reading;
      }),
    );
    const { changed = [], changedTotals = [] } = one.expect;
    // F5 Q4: no amount is corrected before AI has read it. photo-planted.test.ts has what follows after that.
    const amounts = settled.flatMap(({ rows }) =>
      rows.map(({ serial, figures: { amount } }) => ({ serial, amount })),
    );
    expect(
      amounts.filter(({ amount }) => amount?.readAs !== undefined),
    ).toEqual([]);
    for (const { line, readAs } of changed) {
      const { amount } = amounts.find(({ serial }) => serial === line)!;
      expect(amount!.value).toBe(readAs);
      expect(isTrusted(amount)).toBe(false);
    }
    const totals = settled.flatMap(({ totals }) =>
      totals.filter(({ figure }) => figure.readAs !== undefined),
    );
    // A summary can print the same subtotal again.
    expect([...new Set(totals.map(({ name }) => name))]).toEqual(changedTotals);
    for (const { name, of, figure } of totals) {
      expect(figure.value).toBe(
        name === "subtotal"
          ? Object.entries(key.subtotals).find(
              ([section]) => section.toLowerCase() === of!.toLowerCase(),
            )![1]
          : key.totals[name],
      );
      expect(isTrusted(figure)).toBe(true);
    }
  });
});
