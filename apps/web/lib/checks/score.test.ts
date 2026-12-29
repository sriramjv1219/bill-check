import { checkIds, rulesFile, type CheckId } from "@bill-check/core";
import { beforeAll, describe, expect, test } from "vitest";
import { answers, type Answers } from "@/lib/test-tools/bills";
import {
  billOfKey,
  billOfPages,
  pagesOfPdf,
  scoreSheet,
} from "@/lib/test-tools/check-bills";

// S37 to S40: each check against the answer keys, on the keys themselves and on the PDFs as the phone reads them.

const sixty = answers("60");
const pdfs = sixty.filter(({ kind }) => kind === "pdf");

const fromKeys = () =>
  sixty.map((key) => ({ key, bill: billOfKey(key), lineNo: Number }));

/** A line read from a PDF is known by its page and place, and is matched to the key by its order. */
async function fromPdfs() {
  const bills = [];
  for (const key of pdfs) {
    const bill = billOfPages(await pagesOfPdf(key.files[0]!));
    const order = new Map(
      bill.lines.map(({ id }, i) => [id, key.lines[i]!.no]),
    );
    bills.push({ key, bill, lineNo: (id: string) => order.get(id)! });
  }
  return bills;
}

const refused: string[] = [];

/** The harder bills of the checks, as the phone reads them. */
async function fromHarderPdfs() {
  const bills = [];
  for (const key of answers("checks")) {
    const pages = await pagesOfPdf(key.files[0]!);
    // A page that the rules of the phone refuse goes to AI. It tests nothing here.
    if (pages.some(({ pdf }) => pdf!.why)) {
      refused.push(key.bill);
      continue;
    }
    const bill = billOfPages(pages);
    expect(bill.lines.length, key.bill).toBe(key.lines.length);
    const order = new Map(
      bill.lines.map(({ id }, i) => [id, key.lines[i]?.no ?? -1]),
    );
    bills.push({ key, bill, lineNo: (id: string) => order.get(id)! });
  }
  return bills;
}

/** The checks that are set live. Only these have to be right. */
const live = rulesFile.rules
  .filter(({ setting }) => setting === "live")
  .map(({ checkId }) => checkId);

function print(title: string, sheet: ReturnType<typeof scoreSheet>) {
  const rows = checkIds.map((id) => {
    const { expected, found, missed, extra, withError, without } = sheet[id];
    const setting = rulesFile.rules.find(({ checkId }) => checkId === id)!;
    return `${id.padEnd(13)} expected ${expected}, found ${found}, missed ${missed.length}, extra ${extra.length}, bills ${withError} with and ${without} without, ${setting.setting}`;
  });
  process.stdout.write(`\n${title}\n${rows.join("\n")}\n`);
}

describe.each([
  ["all 60 answer keys", fromKeys, 10, 30],
  ["the 30 PDF bills, as read", fromPdfs, 1, 10],
  ["the harder bills, as read", fromHarderPdfs, 0, 0],
] as const)("score sheet on %s", (title, load, withError, without) => {
  let sheet: ReturnType<typeof scoreSheet>;
  beforeAll(async () => {
    const bills: { key: Answers }[] = await load();
    sheet = scoreSheet(bills as Awaited<ReturnType<typeof fromPdfs>>);
    print(title, sheet);
  }, 60_000);

  test.each(live.length ? live : (["none"] as const))(
    "S37.1 S37.2 %s finds what is expected and nothing else",
    (id) => {
      if (id === "none") return;
      const score = sheet[id as CheckId];
      expect({ missed: score.missed, extra: score.extra }).toEqual({
        missed: [],
        extra: [],
      });
      expect(score.withError).toBeGreaterThanOrEqual(withError);
      expect(score.without).toBeGreaterThanOrEqual(without);
    },
  );
});

test("S36.5 the harder bills that the phone does not read by itself are known", () => {
  expect(refused.sort()).toMatchInlineSnapshot(`
    [
      "advance-refund-receipt",
      "discount-on-part",
      "missing-page",
      "row-number-jump",
      "row-number-jump-no-subtotals",
    ]
  `);
});
