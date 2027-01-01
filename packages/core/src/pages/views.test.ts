import { describe, expect, test } from "vitest";
import { newBill, newPage, type PageRecord } from "../reading";
import { items } from "../items";
import type { PhotoReading } from "../device-reading/read-photo";
import type { ReadPage } from "../schema";
import { pageViews } from "./views";

const top = (
  billNumber: string | null,
  printedPage: number | null,
): PhotoReading["headers"][number]["page"] =>
  ({
    header: {},
    billNumber,
    printedPage,
    printedPages: printedPage && 3,
  }) as PhotoReading["headers"][number]["page"];

const photo = (...pages: ReturnType<typeof top>[]): PageRecord => ({
  ...newPage(1, 1, "photo"),
  results: { O1: { ok: true, why: null } },
  photo: {
    why: null,
    missingRows: false,
    gaps: [],
    noMoney: false,
    rows: [],
    totals: [],
    headers: pages.map((page, i) => ({
      reader: (["paddle", "tesseract"] as const)[i]!,
      page,
    })),
    discountPercent: null,
    carry: {} as PhotoReading["carry"],
  },
});

const viewOf = (record: PageRecord) =>
  pageViews(newBill("test"), [record], items)[0]!;

describe("S55.4 a number counts only from PDF text, or when two readings agree", () => {
  test("two readers that agree", () => {
    const view = viewOf(photo(top("ip 100", 2), top("IP100", 2)));
    expect(view).toMatchObject({
      billNumber: "IP100",
      printed: { page: 2, of: 3 },
      sawNumber: true,
    });
  });

  test("two readers that do not, and one reader alone", () => {
    for (const record of [
      photo(top("IP100", 2), top("IP160", 3)),
      photo(top("IP100", 2), top(null, null)),
    ])
      expect(viewOf(record)).toMatchObject({
        billNumber: null,
        printed: null,
        sawNumber: true,
      });
  });

  test("the text of a PDF", () => {
    const page = {
      ...top("IP100", 1),
      printedPages: null,
      rows: [],
      subtotals: [{ section: "Pharmacy", amount: "1,200.00" }],
      totals: { gross: "1,200.00" },
      receipts: [],
      unread: [],
    } as unknown as ReadPage;
    const view = viewOf({
      ...newPage(1, 1, "pdf"),
      results: { P1: { ok: true, why: null } },
      pdf: { page, noMoney: false } as PageRecord["pdf"],
    });
    expect(view).toMatchObject({
      read: true,
      billNumber: "IP100",
      printed: { page: 1, of: null },
      totals: { gross: 120000 },
      subtotals: [{ section: "Pharmacy", paise: 120000 }],
    });
  });
});
