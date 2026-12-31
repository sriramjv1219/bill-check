import { judge, newBill } from "@bill-check/core";
import { items } from "@bill-check/core/items";
import { expect, test } from "vitest";
import { scoreSheet } from "@/lib/test-tools/check-bills";
import { photoKeys, readPhotos, styleOf } from "@/lib/test-tools/photo-bills";
import { photoRecord } from "@/lib/test-tools/settled-photos";

// The points of every made-up photo bill, with only the readers of the phone. No AI has looked at anything.

const bills = (["60", "more", "photos"] as const).flatMap((set) => {
  const pages = readPhotos(set);
  return photoKeys(set).map((key) => {
    const records = pages
      .filter((page) => page.key.bill === key.bill)
      .map(({ reading }, i) => photoRecord(i + 1, reading));
    const judged = judge(newBill("test"), records, items)!;
    const { checkBill: bill, findings, notRun } = judged;
    const lines = new Map(bill.lines.map((line) => [line.id, line]));
    return {
      key,
      records,
      judged,
      bill,
      // An answer key counts through the whole bill, as the made-up bills print it.
      lineNo: (id: string) => lines.get(id)?.serial ?? 0,
      checked: { findings, notRun },
    };
  });
});

test("S51.1 no point that no answer key expects, on any made-up photo", () => {
  const extra = Object.values(scoreSheet(bills)).flatMap(({ extra }) => extra);
  expect(extra).toEqual([]);
});

test("S51.7 every point from a photo says Worth asking", () => {
  expect(
    bills
      .flatMap(({ judged }) => judged.findings)
      .filter((one) => one.class !== "worth_asking"),
  ).toEqual([]);
});

test("S52.1 a real error that is not shown is named: could not confirm, or could not check", () => {
  const silent = bills.flatMap(({ key, bill, judged, lineNo, checked }) => {
    const sheet = scoreSheet([{ key, bill, lineNo, checked }]);
    return Object.entries(sheet).flatMap(([id, { missed }]) =>
      missed.filter(
        () =>
          ![...judged.unconfirmed, ...judged.notRun].some(
            ({ checkId }) => checkId === id,
          ),
      ),
    );
  });
  expect(silent).toEqual([]);
});

test("S54.1 what the phone finds alone, and how many pages need AI", () => {
  const of = (kind: string) => {
    const own = bills.filter(({ key }) => styleOf(key) === kind);
    const sheet = Object.values(scoreSheet(own));
    const sum = (what: "expected" | "found") =>
      sheet.reduce((all, one) => all + one[what], 0);
    const pages = own.flatMap(({ judged }) => [
      ...judged.evidence.pages.values(),
    ]);
    return {
      points: `${sum("found")} of ${sum("expected")}`,
      pages: own.flatMap(({ records }) => records).length,
      needAi: own
        .flatMap(({ records, judged }) =>
          records.map(
            (record, i) =>
              !record.results.O1?.ok ||
              !!judged.evidence.pages.get(i + 1)?.targets.length,
          ),
        )
        .filter(Boolean).length,
      wholePage: pages.filter(({ doubtful, rows }) => doubtful > 0.4 * rows)
        .length,
    };
  };
  expect({ good: of("good-photo"), poor: of("poor-photo") })
    .toMatchInlineSnapshot(`
      {
        "good": {
          "needAi": 45,
          "pages": 145,
          "points": "89 of 106",
          "wholePage": 0,
        },
        "poor": {
          "needAi": 39,
          "pages": 78,
          "points": "29 of 47",
          "wholePage": 4,
        },
      }
    `);
});
