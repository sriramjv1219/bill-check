import { describe, expect, test } from "vitest";
import { pageOf } from "../device-reading/made-up-page";
import { readPdfPage } from "../device-reading/read-pdf";
import { firstPage } from "../device-reading/rows";
import { items } from "../items";
import { photoOfPage } from "../photo/made-up-photo";
import { judge } from "../photo/judge";
import { markKeys } from "../checks/run";
import { newBill, newPage, type BillRecord, type PageRecord } from "../reading";
import { countNames, countsAreOn, countsOf, countStages } from "./counts";

// Made-up bills.

const charge = (no: string, name: string, amount: string) => ({
  no,
  name,
  qty: "1",
  rate: amount,
  amount,
});
const columns = {
  no: "No",
  name: "Particulars",
  qty: "Qty",
  rate: "Rate",
  amount: "Amount",
};
const printed = pageOf([
  "LANTERN HILL HOSPITAL",
  columns,
  charge("1", "Room Rent", "3000.00"),
  charge("2", "Dressing Charges", "250.00"),
  charge("3", "Dressing Charges", "250.00"),
  { name: "Total", amount: "9999.00" },
]);
const pdf: PageRecord = {
  ...newPage(1, 1, "pdf"),
  results: { P1: { ok: true, why: null } },
  pdf: readPdfPage(printed, firstPage),
};
const photo: PageRecord = {
  ...newPage(2, 1, "photo"),
  results: { O1: { ok: true, why: null } },
  photo: photoOfPage({
    rows: [
      { name: "Syringe", qty: 3, rate: 10, amount: 30 },
      { name: "Dressing Charges", qty: 1, rate: 250, amount: 250 },
    ],
  }),
};

const counted = (page: PageRecord[], bill: BillRecord = newBill("made-up")) =>
  Object.fromEntries(
    countStages.map((stage) => [stage, countsOf(stage, bill, page, items)]),
  );

describe("S84 count without names", () => {
  test("S84.1 the counts are off", () => expect(countsAreOn).toBe(false));

  test("S84.2 reading, the second look and the report have their own counts", () => {
    const { read, looked_again, report } = counted([pdf]);
    expect(read).toEqual({ bill_read: 1, pages_read: 1 });
    expect(looked_again).toMatchObject({ route_pdf_rules: 1 });
    expect(report).toMatchObject({ report_opened: 1, lines_read: 3 });
    const found = Object.keys(report!).filter((name) =>
      name.startsWith("found_"),
    );
    expect(found.length).toBeGreaterThan(0);
  });

  test("S84.2 how a photo was read, what stood in the way, and what the family answered", () => {
    const [finding] = judge(newBill("made-up"), [pdf], items)!.findings;
    const bill: BillRecord = {
      ...newBill("made-up"),
      photoPages: 1,
      deviceMs: 65_000,
      timeouts: 1,
      answers: [{ ask: "every_page", answer: "yes" }],
      marks: Object.fromEntries(
        markKeys(finding!).map((key) => [key, "ask" as const]),
      ),
      noHelp: { code: "DAILY_LIMIT", from: null, all: true },
    };
    const page: PageRecord = { ...photo, aiWhy: ["too_doubtful"] };
    const first = countsOf("read", bill, [page], items);
    expect(first).toMatchObject({
      device_time_1_to_2m: 1,
      device_timed_out: 1,
    });
    expect(
      countsOf("looked_again", bill, [{ ...page, leftOut: "stopped" }], items),
    ).toMatchObject({
      ai_limit_met: 1,
      family_stopped_waiting: 1,
      why_too_doubtful: 1,
    });
    expect(countsOf("report", bill, [pdf], items)).toMatchObject({
      every_page_yes: 1,
      will_ask: 1,
    });
  });

  test("S84.2 a photo page with cut-outs that AI read, and one that was read in part", () => {
    const crop = {
      want: "rows" as const,
      why: "rows_disagree" as const,
      ids: ["a", "b"],
      around: [],
      page: pdf.pdf!.page!,
    };
    const page: PageRecord = { ...photo, crops: [crop] };
    expect(
      countsOf("looked_again", newBill("made-up"), [page], items),
    ).toMatchObject({ route_device_ai_rows: 1, rows_settled: 2 });
    const partly: PageRecord = {
      ...photo,
      results: { O1: { ok: true, why: null }, O3: { ok: false, why: null } },
      leftOut: "family",
    };
    expect(
      countsOf("read", newBill("made-up"), [partly], items),
    ).not.toHaveProperty("pages_read", 0);
  });

  test("S84.3 every name is on the list, and no count holds text or money", () => {
    for (const pages of [[pdf], [photo], [pdf, photo]])
      for (const counts of Object.values(counted(pages)))
        for (const [name, by] of Object.entries(counts)) {
          expect(countNames.has(name), name).toBe(true);
          expect(by).toBeGreaterThan(0);
          expect(by).toBeLessThanOrEqual(2500);
          expect(name).not.toMatch(/lantern|dressing|room/);
        }
  });
});
