import { describe, expect, test } from "vitest";
import { toBill } from "../bill";
import { toCheckBill } from "../checks/input";
import { runChecks } from "../checks/run";
import { layOut, firstPage, type Carry } from "../device-reading/rows";
import { readHeader } from "../device-reading/header";
import { pageOf, type Cells } from "../device-reading/made-up-page";
import { readPdfPage } from "../device-reading/read-pdf";
import { readPhotoPage } from "../device-reading/read-photo";
import { items } from "../items";
import { newBill, newPage, type PageRecord } from "../reading";
import { pageQuestion } from "./index";
import { pageViews } from "./views";

const headings: Cells = {
  no: "#",
  name: "Particulars",
  qty: "Qty",
  rate: "Rate",
  amount: "Amount",
};
const row = (no: number, amount = "10.00"): Cells => ({
  no: String(no),
  name: `Item ${no}`,
  qty: "1",
  rate: amount,
  amount,
});

/** Pages of a PDF, read in the order of the upload, as the app keeps them. */
function read(...uploaded: (Cells | string)[][]): PageRecord[] {
  let carry: Carry = firstPage;
  return uploaded.map((lines, i) => {
    const reading = readPdfPage(pageOf(lines), carry);
    ({ carry } = reading);
    return {
      ...newPage(1, i + 1, "pdf"),
      results: { P1: { ok: !reading.why, why: reading.why } },
      pdf: reading,
    };
  });
}

const bill = newBill("test");

describe("review of stage 3", () => {
  test("S59.4 finding 1: a bare subtotal goes with the page that now stands before", () => {
    const [one, two, three] = read(
      [headings, "LABORATORY", row(1)],
      [
        headings,
        row(8, "20.00"),
        { name: "Sub Total", amount: "80.00" },
        { name: "Gross Total", amount: "90.00" },
      ],
      [headings, "PHARMACY", ...[2, 3, 4, 5, 6, 7].map((n) => row(n))],
    );
    const sorted = [one!, three!, two!];
    expect(
      runChecks(toCheckBill(bill, sorted, items)!).findings.map(
        ({ checkId }) => checkId,
      ),
    ).not.toContain("CAL-02");
  });

  test.each([
    ["Bill No: IP-100 Date: 02-10-2026", "IP-100"],
    ["Invoice No: IP 2201", "IP 2201"],
    ["Bill No Date", null],
    ["Invoice No Batch", null],
    ["Bill No: 02-10-2026", null],
    ["Bill No Date: 02-10-2026", null],
  ])("S56.1 finding 2: the number of '%s'", (line, number) => {
    expect(
      readHeader(layOut(pageOf([line, headings, row(1)]), firstPage))
        .billNumber,
    ).toBe(number);
  });

  test("S58.2 finding 3: rows that are on another page are not missing", () => {
    const pages = read(
      [headings, ...[1, 2, 3, 4, 5].map((n) => row(n))],
      [headings, ...[11, 12, 13, 14, 15].map((n) => row(n))],
      [headings, ...[6, 7, 8, 9, 10].map((n) => row(n))],
      [{ name: "Gross Total", amount: "150.00" }],
    );
    expect(pageQuestion(pageViews(bill, pages, items))?.ask ?? null).toBeNull();
  });

  test("S59.4 finding 4: a heading at the foot of a page heads the next one", () => {
    const pages = read(
      [headings, "LABORATORY", row(1), "PHARMACY"],
      [headings, row(2)],
    );
    expect(toBill(bill, pages, items).pages[1]!.lines[0]!.section).toBe(
      "PHARMACY",
    );
  });

  const photo = (more: Partial<NonNullable<PageRecord["photo"]>>, ok = true) =>
    ({
      ...newPage(1, 1, "photo"),
      results: { O1: { ok, why: null } },
      photo: {
        why: null,
        missingRows: false,
        gaps: [],
        noMoney: true,
        rows: [],
        totals: [],
        headers: [],
        discountPercent: null,
        ...more,
      },
    }) as unknown as PageRecord;

  test("S61.1 finding 5: a page on which the phone read a row is not asked", () => {
    const record: PageRecord = {
      ...photo({ rows: [{}] as never, noMoney: false }),
      results: { O1: { ok: true, why: null }, O3: { ok: true, why: null } },
      ai: {
        isBill: false,
        rows: [],
        totals: {},
        subtotals: [],
      } as unknown as PageRecord["ai"],
    };
    expect(pageViews(bill, [record], items)[0]!.noMoney).toBe(false);
  });

  test("S55.5 finding 6: a page that is not read yet is not asked", () => {
    const view = pageViews(
      bill,
      [photo({ why: "reader_failed" }, false)],
      items,
    );
    expect(view[0]).toMatchObject({ read: false, noMoney: false });
  });

  test("S59.3 finding 7: a bill without headings can still be asked about", () => {
    const pages = read(
      [headings, row(1)].map((one) => ({ ...(one as Cells), no: "" })),
      [headings, row(2)].map((one) => ({ ...(one as Cells), no: "" })),
    );
    const views = pageViews(bill, pages, items);
    expect(
      pageQuestion([
        { ...views[0]!, totals: { gross: 900 }, hasStayDates: false },
        { ...views[1]!, hasStayDates: true },
      ])?.ask,
    ).toBe("order");
  });
});

/** Pages that are photos, both readers seeing the same, read in the order of the upload. */
function photos(...uploaded: (Cells | string)[][]): PageRecord[] {
  let carry: Carry = firstPage;
  return uploaded.map((lines, i) => {
    const text = pageOf(lines);
    const reading = readPhotoPage(
      { paddle: text, tesseract: text },
      null,
      carry,
    );
    ({ carry } = reading);
    return {
      ...newPage(i + 1, 1, "photo"),
      results: { O1: { ok: !reading.why, why: reading.why } },
      photo: reading,
    };
  });
}

describe("second review of stage 3", () => {
  test("S59.4 finding 1: a heading at the foot of a photo page goes on to the next", () => {
    const pages = photos(
      [
        headings,
        "LABORATORY",
        row(1),
        row(2),
        { name: "Sub Total", amount: "20.00" },
        "PHARMACY",
      ],
      [headings, row(3, "30.00"), row(4, "40.00")],
    );
    expect(
      toBill(bill, pages, items)!.pages[1]!.lines.map(({ section }) => section),
    ).toEqual(["PHARMACY", "PHARMACY"]);
  });

  test("S56.4 finding 2: a 'Bill No' line inside the table is not the number of the bill", () => {
    const pages = read(
      ["Bill No: IP-100", headings, "PHARMACY", row(1)],
      [
        headings,
        "Bill No: PH-5521",
        row(2),
        { name: "Gross Total", amount: "20.00" },
      ],
    );
    expect(pageQuestion(pageViews(bill, pages, items))).toBeNull();
  });

  test("S55.5 finding 3: a page that is not read is not asked about as a copy", () => {
    const pages = photos(
      [headings, row(1), row(2), row(3)],
      [headings, row(1), row(2), row(3)],
    );
    pages[1] = {
      ...pages[1]!,
      results: { O1: { ok: false, why: null } },
      photo: { ...pages[1]!.photo!, missingRows: true, gaps: [3] },
    };
    expect(pageQuestion(pageViews(bill, pages, items))?.ask).not.toBe(
      "same_page",
    );
  });

  test("finding 4: rows lost at the top of a page are seen beside rows without a number", () => {
    const unnumbered = (no: string, name: string): Cells => ({
      no,
      name,
      qty: "1",
      rate: "10.00",
      amount: "10.00",
    });
    const second = [
      headings,
      ...["Cotton", "Gauze", "Mask", "Glove"].map((name) =>
        unnumbered("", name),
      ),
      unnumbered("12", "Tape"),
      unnumbered("13", "Tube"),
    ];
    const first = [headings, ...[1, 2, 3, 4, 5].map((no) => row(no))];
    expect(photos(first, second)[1]!.photo!.missingRows).toBe(true);
    expect(read(first, second)[1]!.pdf!.why).toBe("incomplete_text");
  });
});

describe("second review of stage 3, two bills", () => {
  test("S55.5 a page that is not read is not asked about as another bill", () => {
    const pages = photos(
      ["Bill No: IP-100", headings, row(1)],
      ["Bill No: IP-222", headings, row(2)],
    );
    pages[1] = {
      ...pages[1]!,
      results: { O1: { ok: false, why: null } },
      photo: { ...pages[1]!.photo!, missingRows: true, gaps: [1] },
    };
    expect(pageQuestion(pageViews(bill, pages, items))?.ask).not.toBe(
      "two_bills",
    );
  });
});

describe("the fix for a 'Bill No' inside the table", () => {
  test("S56.1 a later page keeps the number at its head, under the columns of the page before", () => {
    const pages = photos(
      ["Bill No: IP-1000", headings, row(1), row(2)],
      ["Bill No: IP-2222", headings, row(3), row(4)],
    );
    expect(pageQuestion(pageViews(bill, pages, items))?.ask).toBe("two_bills");
  });
});
