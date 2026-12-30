import { describe, expect, test } from "vitest";
import { changedIn, stayProblem, toBill } from "./bill";
import type { Stay } from "./reading";
import { toBreakdown } from "./breakdown";
import { pageOf, type Cells } from "./device-reading/made-up-page";
import { readPdfPage } from "./device-reading/read-pdf";
import { readPhotoPage } from "./device-reading/read-photo";
import { firstPage, type Carry } from "./device-reading/rows";
import { items } from "./items";
import { hasRows, newBill, newPage, type PageRecord } from "./reading";
import type { PageText, ReadPage, ReadRow } from "./schema";

// S30, S31 and S33 on small made-up pages. All made-up bills are in whole-bills.test.ts in apps/web.

const headings: Cells = {
  no: "#",
  date: "Date",
  name: "Particulars",
  qty: "Qty",
  rate: "Rate",
  amount: "Amount",
};
const row = (no: number, name: string, amount: string): Cells => ({
  no: String(no),
  date: "07-10-26",
  name,
  qty: "1",
  rate: amount,
  amount,
});
const total = (name: string, amount: string): Cells => ({ name, amount });
const top = ["Lantern Hill Hospital", { no: "Admitted: 10-12-2026" }];
const plain = [
  headings,
  "PHARMACY",
  row(1, "Paracetamol 650mg Tab", "100.00"),
  row(2, "Urine Bag", "300.00"),
];

/** A PDF of these pages, with what goes on from one to the next. */
function pdf(...pages: (Cells | string)[][]): PageRecord[] {
  let carry: Carry = firstPage;
  return pages.map((lines, i) => {
    const reading = readPdfPage(pageOf(lines), carry);
    ({ carry } = reading);
    return {
      ...newPage(1, i + 1, "pdf"),
      pdf: reading,
      results: { P1: { ok: true, why: null } },
    };
  });
}

const photo = (
  paddle: PageText,
  tesseract: PageText = paddle,
  changes: Partial<PageRecord> = {},
): PageRecord => ({
  ...newPage(1, 1, "photo"),
  photo: readPhotoPage({ paddle, tesseract }, null, firstPage),
  results: { O1: { ok: true, why: null } },
  ...changes,
});
const swap = (text: PageText, from: string, to: string): PageText => ({
  ...text,
  words: text.words.map((word) =>
    word.text === from ? { ...word, text: to } : word,
  ),
});

const lost: PageRecord = {
  ...newPage(1, 9, "photo"),
  results: {
    O1: { ok: false, why: "no_columns" },
    O3: { ok: false, why: null, error: "BAD_READING" },
  },
};
const bill = (pages: PageRecord[], corrected = newBill("r").corrected) =>
  toBill({ ...newBill("r"), corrected }, pages, items);
const money = (pages: PageRecord[]) => toBreakdown(bill(pages));

const aiRow = (text: string, changes: Partial<ReadRow> = {}): ReadRow => ({
  section: null,
  serial: null,
  text,
  from: null,
  to: null,
  qty: "1",
  unit: null,
  rate: null,
  mrp: null,
  amount: "10.00",
  discount: null,
  tax: null,
  top: null,
  bottom: null,
  ...changes,
});
const byAi = (
  rows: ReadRow[],
  changes: Partial<ReadPage> = {},
): PageRecord => ({
  ...newPage(1, 1, "photo"),
  results: { O3: { ok: true, why: null } },
  ai: {
    isBill: true,
    printedPage: null,
    printedPages: null,
    header: null,
    billNumber: null,
    pdfCheck: null,
    rows,
    subtotals: [],
    discountPercent: null,
    totals: {},
    receipts: [],
    unread: [],
    ...changes,
  },
});

describe("S30 the hospital and the dates", () => {
  test("S30.1 what was not read is empty, and then no nights are counted", () => {
    expect(bill(pdf(plain))).toMatchObject({
      hospital: null,
      admitted: null,
      discharged: null,
      nights: null,
      total: null,
    });
    expect(bill(pdf([...top, ...plain]))).toMatchObject({
      hospital: { value: "Lantern Hill Hospital", clear: true },
      admitted: { value: "2026-12-10", clear: true },
      discharged: null,
      nights: null,
    });
  });

  test("S30.1 what the two readers of a photo see differently is not clear", () => {
    const seen = pageOf([...top, ...plain]);
    const other = swap(
      swap(seen, "Lantern Hill Hospital", "Lantem Hill Hospital"),
      "Admitted: 10-12-2026",
      "Admitted: 16-12-2026",
    );
    expect(bill([photo(seen, other)])).toMatchObject({
      hospital: { value: "Lantern Hill Hospital", clear: false },
      admitted: { value: "2026-12-10", clear: false },
    });
  });

  test("S30.1 a large text that only one reader takes for a name is not shown", () => {
    const seen = pageOf(plain);
    const large = {
      ...seen,
      words: [
        { ...seen.words[0]!, text: "SAMPLE COPYX", top: 2, bottom: 6 },
        ...seen.words,
      ],
    };
    expect(bill([photo(seen, large)]).hospital).toBeNull();
  });

  test("S30.4 the title of a bill or a patient is never taken for the hospital", () => {
    for (const title of ["FINAL BILL", "Mrs. Test Patient", "Tax Invoice"]) {
      const seen = pageOf(plain);
      const words = [
        { ...seen.words[0]!, text: title, top: 2, bottom: 6 },
        ...seen.words,
      ];
      const [page] = pdf(plain);
      const pdfPage = readPdfPage({ ...seen, words }, firstPage);
      expect(bill([{ ...page!, pdf: pdfPage }]).hospital, title).toBeNull();
    }
  });

  test.each([
    "Dr. Mehta Hospital",
    "Shri Ram Hospital",
    "Baby Memorial Hospital",
    "Smt. Test Nursing Home",
  ])("S30.1 %s is a hospital, though it begins like a person", (name) => {
    const [page] = pdf([name, ...plain]);
    expect(bill([page!]).hospital?.value).toBe(name);
  });

  test("S30.2 what the family typed counts before what was read, also if it is empty", () => {
    const corrected = {
      hospital: "Neem Grove",
      admitted: "2026-12-10",
      discharged: "2026-12-14",
    };
    const pages = pdf([...top, ...plain]);
    expect(bill(pages, corrected)).toMatchObject({
      hospital: { value: "Neem Grove", clear: true },
      nights: 4,
    });
    expect(bill(pages, { ...corrected, admitted: null })).toMatchObject({
      admitted: null,
      nights: null,
    });
  });

  test("S30.2 what the family did not change is still filled by what is read later", () => {
    const read = bill(pdf(plain));
    const typed = { hospital: "Neem Grove", admitted: null, discharged: null };
    const corrected = changedIn(read, typed);
    expect(corrected).toEqual({ hospital: "Neem Grove" });
    const better = pdf([...top, ...plain]);
    expect(bill(better, corrected)).toMatchObject({
      hospital: { value: "Neem Grove", clear: true },
      admitted: { value: "2026-12-10", clear: true },
      discharged: null,
    });
    // A date that was read, and that the family took out.
    expect(
      changedIn(bill(better), { ...typed, hospital: "Lantern Hill Hospital" }),
    ).toEqual({ admitted: null });
  });

  test.each(["FINAL BILL", "GSTIN: 27AB"])(
    "S30.1 the name of the hospital is known with %s close beside it",
    (beside) => {
      const seen = pageOf(plain);
      const large = { ...seen.words[0]!, top: 2, bottom: 6 };
      const words = [
        { ...large, text: "City Hospital", left: 5, right: 35 },
        { ...large, text: beside, left: 39, right: 70 },
        ...seen.words,
      ];
      const [page] = pdf(plain);
      const reading = readPdfPage({ ...seen, words }, firstPage);
      expect(bill([{ ...page!, pdf: reading }]).hospital?.value).toBe(
        "City Hospital",
      );
    },
  );

  test("S30.3 what has to be put right before it can be kept", () => {
    const stay = {
      hospital: "Neem Grove",
      admitted: "2026-12-10",
      discharged: "2026-12-10",
    };
    const problem = (changes: Partial<Stay>) =>
      stayProblem({ ...stay, ...changes }, "2026-12-29");
    expect(problem({})).toBeNull();
    expect(problem({ admitted: null })).toBeNull();
    for (const hospital of [" ", null])
      expect(problem({ hospital })).toEqual({
        field: "hospital",
        is: "hospital",
      });
    expect(problem({ admitted: "2026-12-11" })).toEqual({
      field: "discharged",
      is: "order",
    });
    expect(problem({ admitted: "0026-12-11" })).toEqual({
      field: "admitted",
      is: "date",
    });
    expect(problem({ discharged: "2026-02-30" })).toEqual({
      field: "discharged",
      is: "date",
    });
    expect(problem({ discharged: "2026-12-30" })).toEqual({
      field: "discharged",
      is: "future",
    });
    expect(problem({ discharged: "2026-12-29" })).toBeNull();
  });
});

describe("S31 the lines", () => {
  test("S31.2 a figure that the readers see differently is marked, and the first reader's is shown", () => {
    const seen = pageOf(plain);
    const other = {
      ...seen,
      words: seen.words.map((word, i, all) =>
        word.text === "300.00" &&
        all.findLastIndex((w) => w.text === "300.00") === i
          ? { ...word, text: "800.00" }
          : word,
      ),
    };
    const [first, second] = bill([photo(seen, other)]).pages[0]!.lines;
    expect(first!.notClear).toEqual([]);
    expect(second).toMatchObject({ amountPaise: 30_000, notClear: ["amount"] });

    // Setting the name right says nothing about the figure.
    const corrected = toBill(
      {
        ...newBill("r"),
        edits: [
          {
            file: 1,
            at: 1,
            line: 2,
            was: {
              source: "photo",
              text: second!.text,
              qtyMilli: second!.qtyMilli,
              ratePaise: second!.ratePaise,
              amountPaise: second!.amountPaise,
            },
            text: "Another name",
            qtyMilli: second!.qtyMilli,
            ratePaise: second!.ratePaise,
            amountPaise: second!.amountPaise,
          },
        ],
      },
      [photo(seen, other)],
      items,
    ).pages[0]!.lines[1];
    expect(corrected).toMatchObject({
      text: "Another name",
      notClear: ["amount"],
    });
  });

  test("S31.2 S46.8 where the readings differ, what AI read is shown before what the phone read", () => {
    const seen = pageOf(plain);
    const page = photo(seen, swap(seen, "100.00", "160.00"));
    const amountOf = (page: PageRecord) => {
      const { amountPaise, notClear } = bill([page]).pages[0]!.lines[0]!;
      return { amountPaise, notClear };
    };
    expect(amountOf(page)).toMatchObject({ amountPaise: 10000 });
    const helped = {
      ...byAi([aiRow("Paracetamol 650mg Tab", { amount: "190.00" })]),
      photo: page.photo,
    };
    expect(amountOf(helped)).toEqual({
      amountPaise: 19000,
      notClear: expect.arrayContaining(["amount"]),
    });
  });

  test("S31.3 a line in another language is no line, and the English ones around it stay", () => {
    const [page] = bill(
      pdf([
        ...plain,
        row(3, "ड्रेसिंग शुल्क", "50.00"),
        row(4, "மருந்து கட்டணம்", "60.00"),
        row(5, "Urine Bag शुल्क", "70.00"),
      ]),
    ).pages;
    expect(page!.lines.map(({ serial }) => serial)).toEqual([1, 2, 5]);
    expect(page!.unread).toEqual([
      { after: 2, reason: "language" },
      { after: 2, reason: "language" },
    ]);
  });

  test("S31.3 an English line that the first reader has no name for stays a line", () => {
    const seen = pageOf(plain);
    const nameless = {
      ...seen,
      words: seen.words.filter(({ text }) => text !== "Urine Bag"),
    };
    const [page] = bill([photo(nameless, seen)]).pages;
    expect(page!.lines.map(({ text }) => text)).toEqual([
      "Paracetamol 650mg Tab",
      "Urine Bag",
    ]);
    const nonsense = swap(seen, "Urine Bag", "staf Afefd");
    expect(bill([photo(nameless, nonsense)]).pages[0]).toMatchObject({
      lines: [{ serial: 1 }],
      unread: [{ after: 1, reason: "language" }],
    });
  });

  test("S31.1 a row number that was misread is known if the others go on, also on the next page", () => {
    const numbersOf = (pages: PageRecord[]) =>
      bill(pages).pages.flatMap(({ lines }) =>
        lines.map(({ serial }) => serial),
      );
    const seen = pageOf(plain);
    const misread = photo(swap(seen, "2", "Z"), swap(seen, "2", "7"));
    expect(numbersOf([misread])).toEqual([1, null]);
    const next = byAi([aiRow("ECG", { serial: 3 })]);
    expect(numbersOf([misread, next])).toEqual([1, 2, 3]);
    const later = byAi([aiRow("ECG", { serial: 9 })]);
    expect(numbersOf([misread, later])).toEqual([1, null, 9]);
    // A bill without row numbers has none.
    expect(numbersOf([byAi([aiRow("ECG"), aiRow("ECG")])])).toEqual([
      null,
      null,
    ]);
  });

  test("S31.4 the place of a row that nobody read is known", () => {
    const seen = pageOf([
      ...plain,
      row(4, "Urine Bag", "50.00"),
      row(5, "Urine Bag", "60.00"),
    ]);
    expect(bill([photo(seen)]).pages[0]!.unread).toEqual([
      { after: 2, reason: "other" },
    ]);
    // A photo that ends too early.
    const cutOff = photo(pageOf(plain), undefined, { cutOff: true });
    expect(bill([cutOff]).pages[0]!.unread).toEqual([
      { after: 2, reason: "other" },
    ]);
  });

  test("S31.4 so are the rows that AI could not read", () => {
    const page = byAi([aiRow("Urine Bag"), aiRow("दवा"), aiRow("ECG")], {
      unread: [
        { afterRow: 0, reason: "blurred" },
        { afterRow: 2, reason: "language" },
        { afterRow: 3, reason: "cut_off" },
      ],
    });
    expect(bill([page]).pages[0]!.unread).toEqual([
      { after: 0, reason: "other" },
      { after: 1, reason: "language" },
      { after: 1, reason: "language" },
      { after: 2, reason: "other" },
    ]);
  });

  test("S31.4 a place that AI gives outside the rows is shown at the nearest end", () => {
    const page = byAi([aiRow("Urine Bag"), aiRow("ECG")], {
      unread: [
        { afterRow: 20, reason: "blurred" },
        { afterRow: -1, reason: "blurred" },
        { afterRow: 1.5, reason: "blurred" },
      ],
    });
    expect(bill([page]).pages[0]!.unread).toEqual([
      { after: 0, reason: "other" },
      { after: 1, reason: "other" },
      { after: 2, reason: "other" },
    ]);
  });

  test("S32.1 a section that has only a line in Hindi on its page goes on too", () => {
    const first = byAi([
      aiRow("Something", { section: "LABORATORY" }),
      aiRow("दवा", { section: "PHARMACY" }),
    ]);
    const lines = bill([first, byAi([aiRow("Something new")])]).pages[1]!.lines;
    expect(lines).toMatchObject([
      { section: "PHARMACY", category: "medicines" },
    ]);
  });

  test("a page that AI says is no bill gives nothing, also not what the phone saw on it", () => {
    const page = photo(pageOf([...top, ...plain, total("Total", "400.00")]));
    const refused = {
      ...page,
      results: { ...page.results, O3: { ok: true, why: null } },
    } as PageRecord;
    expect(hasRows(refused)).toBe(false);
    expect(bill([refused])).toMatchObject({
      hospital: null,
      admitted: null,
      total: null,
      pages: [{ lines: [], hasTotals: false }],
    });
  });

  test("S32.1 a section goes on over the end of a page, also on one that AI read", () => {
    const [page] = pdf(plain);
    const lines = bill([page!, byAi([aiRow("Something new")])]).pages[1]!.lines;
    expect(lines).toMatchObject([
      { section: "PHARMACY", category: "medicines", itemId: null },
    ]);
  });

  test("S31.1 a name is never cut short to fit the item list", () => {
    const whole = "Consultant Visit - Dr Test One";
    const seen = pageOf([headings, row(1, whole, "900.00")]);
    const shown = (text: string) =>
      bill([photo(seen, swap(seen, whole, text))]).pages[0]!.lines[0]!.text;
    expect(shown("Consultant Visit")).toBe(whole);
    // A letter that one reader has wrong is another matter.
    const list = pageOf([headings, row(1, "Syringe 5m1", "9.00")]);
    const other = swap(list, "Syringe 5m1", "Syringe 5ml");
    expect(bill([photo(list, other)]).pages[0]!.lines[0]!.text).toBe(
      "Syringe 5ml",
    );
  });

  test("S32.4 if the readers' names are two items, it is neither", () => {
    const seen = pageOf([headings, "PHARMACY", row(1, "Syringe 5ml", "9.00")]);
    const other = swap(seen, "Syringe 5ml", "Syringe 10ml");
    expect(bill([photo(seen, other)]).pages[0]!.lines[0]).toMatchObject({
      text: "Syringe 5ml",
      itemId: null,
      category: "consumables",
    });
  });
});

describe("S33 the breakdown", () => {
  test("S33.2 less than the total: the rest is not itemised", () => {
    expect(
      money(pdf([...plain, total("Gross Total", "450.50")])),
    ).toMatchObject({
      groups: [
        { category: "consumables", paise: 30_000, percent: 67 },
        { category: "medicines", paise: 10_000, percent: 22 },
      ],
      linesPaise: 40_000,
      gapPaise: 5050,
    });
  });

  test("S33.2 more than the total: the difference is known, and no bar is too long", () => {
    const { groups, gapPaise } = money(
      pdf([...plain, total("Gross Total", "250.00")]),
    );
    expect(gapPaise).toBe(-15_000);
    expect(groups.map(({ percent }) => percent)).toEqual([100, 40]);
  });

  test("S33.3 everything printed below the total, on this page or the next", () => {
    const below = [
      total("Discount (5%)", "20.00"),
      total("GST", "10.00"),
      total("Round off", "-0.40"),
      total("Net Amount", "389.60"),
      total("Advance Paid", "400.00"),
      total("Refund Due", "10.40"),
    ];
    const gross = total("Gross Total", "400.00");
    for (const pages of [
      pdf([...plain, gross, ...below]),
      pdf([...plain, gross], below),
      pdf(plain, [gross, ...below]),
    ])
      expect(money(pages)).toMatchObject({
        total: { value: 40_000 },
        after: {
          discount: { value: 2000 },
          tax: { value: 1000 },
          roundOff: { value: -40 },
          net: { value: 38_960 },
          credited: { value: 40_000 },
          balance: { value: -1040 },
        },
      });
  });

  test("S33.3 the totals of a photo mean the same as those of a PDF", () => {
    const lines = [
      ...plain,
      total("Gross", "400.00"),
      total("Discount", "20.00"),
      total("Grand Total", "380.00"),
      total("Advance", "100.00"),
      total("Net Payable", "280.00"),
    ];
    const wanted = {
      total: { value: 40_000, clear: true },
      after: {
        net: { value: 38_000, clear: true },
        credited: { value: 10_000, clear: true },
        balance: { value: 28_000, clear: true },
      },
    };
    expect(money(pdf(lines))).toMatchObject(wanted);
    expect(money([photo(pageOf(lines))])).toMatchObject(wanted);
  });

  test("S33.3 a bill that prints only what is to be paid", () => {
    const only = (...below: Cells[]) => bill(pdf([...plain, ...below])).total;
    const net = total("Net Amount", "400.00");
    expect(only(net)?.value).toBe(40_000);
    expect(
      only(net, total("Advance", "100.00"), total("Balance", "300.00"))?.value,
    ).toBe(40_000);
    // What is left after an advance, or after a discount, is not the full amount.
    expect(only(total("Advance", "100.00"), net)).toBeNull();
    expect(only(total("Discount", "50.00"), net)).toBeNull();
  });

  test("S33.3 two discounts and what is to be paid, on a page of their own", () => {
    const last = [
      total("Sponsor Discount :", "30.00"),
      total("Hospital Discount :", "20.00"),
      total("Total Net Amount :", "350.00"),
    ];
    const wanted = {
      total: null,
      linesPaise: 40_000,
      after: { discount: { value: 5000 }, net: { value: 35_000 } },
    };
    const pages = pdf(plain, last);
    expect(pages[1]!.pdf!.why).toBeNull();
    expect(money(pages)).toMatchObject(wanted);
    // On the page with the lines, they are no charges.
    expect(money(pdf([...plain, ...last]))).toMatchObject(wanted);
    expect(money([photo(pageOf([...plain, ...last]))])).toMatchObject(wanted);
    // With a page missing, nobody knows what they were taken from.
    expect(money([...pages, lost]).after).toEqual({});
  });

  test("S33.3 discounts that are taken off in the lines already are not taken off again", () => {
    const paid = (net: string) =>
      money(
        pdf(plain, [
          total("Sponsor Discount", "30.00"),
          total("Hospital Discount", "20.00"),
          total("Total Net Amount", net),
        ]),
      );
    const after = (net: string) => paid(net).after;
    // The lines come to 400.00. The hospital can round what is to be paid.
    for (const net of ["400.00", "400.60", "399.50"]) {
      expect(after(net).discount).toBeUndefined();
      expect(after(net).net).toBeDefined();
      expect(paid(net).discountInLines).toBe(true);
    }
    expect(after("350.00").discount?.value).toBe(5000);
    expect(paid("350.00").discountInLines).toBe(false);
    expect(after("398.00").discount?.value).toBe(5000);
    // A discount of one rupee is no rounding.
    const small = [total("Discount", "1.00"), total("Net Amount", "399.00")];
    expect(money(pdf(plain, small)).after.discount?.value).toBe(100);
  });

  test("S33.3 the total of all discounts counts before its parts", () => {
    const parts = [
      total("Gross Total", "400.00"),
      total("Sponsor Discount", "30.00"),
      total("Hospital Discount", "20.00"),
    ];
    const discount = (...more: Cells[]) =>
      money(pdf([...plain, ...parts, ...more])).after.discount?.value;
    expect(discount()).toBe(5000);
    expect(discount(total("Total Discount", "50.00"))).toBe(5000);
  });

  test("a discount below zero among the lines is still a line", () => {
    const lines = [...plain, total("Pharmacy Discount", "-50.00")];
    expect(
      money(pdf([...lines, total("Gross Total", "350.00")])),
    ).toMatchObject({ linesPaise: 35_000, gapPaise: 0 });
  });

  test("a rate of 8.5 is shown as 8.50", () => {
    const line = { ...row(1, "Urine Bag", "17.00"), qty: "2", rate: "8.5" };
    expect(bill(pdf([headings, line])).pages[0]!.lines[0]).toMatchObject({
      ratePaise: 850,
    });
  });

  test("S33.4 without the page with the total, there is no advance and no balance", () => {
    expect(money([...pdf(plain), lost])).toMatchObject({
      total: null,
      gapPaise: null,
      linesPaise: 40_000,
      after: {},
    });
    const below = [total("Advance", "100.00"), total("Balance", "300.00")];
    expect(money(pdf(plain, below)).after).toEqual({});
  });

  describe("S30.1 S33.2 a zero is not the total of a bill that has charges", () => {
    const real = [
      total("Gross Total", "400.00"),
      total("Advance Paid", "300.00"),
      total("Balance", "100.00"),
    ];
    /** Behind the bill, as on a receipt. */
    const behind = [headings, total("Total", "0.00")];
    const isRight = (pages: PageRecord[]) => {
      const found = bill(pages);
      expect(found.total).toEqual({ value: 40_000, clear: true });
      expect(found.totals.credited?.value).toBe(30_000);
      expect(found.totals.balance?.value).toBe(10_000);
      expect(toBreakdown(found).gapPaise).toBe(0);
    };

    test("on a page behind the real total, in a PDF and in photos", () => {
      const pages = [[...plain, ...real], behind];
      isRight(pdf(...pages));
      isRight(pages.map((page) => photo(pageOf(page))));
    });

    test("on a page behind the real total that has a row without an amount", () => {
      const last = byAi([aiRow("Urine Bag", { amount: null })], {
        totals: { gross: "0.00" },
      });
      const pages = [...pdf([...plain, ...real]), last];
      expect(bill(pages).pages[1]!.lines).toMatchObject([
        { amountPaise: null },
      ]);
      isRight(pages);
    });

    test("on the page of the real total, above it", () => {
      const page = [...plain, total("Total", "0.00"), ...real];
      for (const read of [pdf(page), [photo(pageOf(page))]])
        expect(bill(read).total?.value).toBe(40_000);
    });

    test("without another total, it is not read, and what has to be paid can still be zero", () => {
      expect(bill(pdf(plain, behind)).total).toBeNull();
      const paid = bill(pdf([...plain, total("Net Amount", "0.00")]));
      expect(paid.total).toBeNull();
      expect(paid.totals.net?.value).toBe(0);
    });

    test("a bill on which nothing is charged keeps its zero", () => {
      const free = [
        headings,
        row(1, "Urine Bag", "0.00"),
        total("Gross Total", "0.00"),
      ];
      expect(bill(pdf(free)).total?.value).toBe(0);
    });
  });

  test("a list added behind the totals does not hide them", () => {
    const pages = pdf([...plain, total("Gross Total", "400.00")], plain);
    expect(bill(pages).total?.value).toBe(40_000);
  });

  test("a line without an amount is in no sum", () => {
    const { groups, linesPaise } = money([
      byAi([aiRow("Urine Bag", { amount: null }), aiRow("ECG")]),
    ]);
    expect(groups).toEqual([
      { category: "procedures", paise: 1000, percent: 100 },
    ]);
    expect(linesPaise).toBe(1000);
  });

  test("a group of returns is below zero, and its bar is empty", () => {
    const { groups } = money([
      byAi([aiRow("Urine Bag", { amount: "-5.00" }), aiRow("ECG")]),
    ]);
    expect(groups.at(-1)).toEqual({
      category: "consumables",
      paise: -500,
      percent: 0,
    });
    expect(money([byAi([])]).groups).toEqual([]);
  });
});

test("a stamp beside a list of receipts does not make a charge of one", () => {
  const seen = pageOf([
    ...plain,
    { name: "ADVANCE RECEIPTS" },
    { no: "TEST STAMP", name: "R0121 02-10-2026", amount: "250.00" },
  ]);
  const page = photo(seen);
  expect(page.photo!.rows).toHaveLength(2);
  expect(page.photo!.totals).toMatchObject([{ name: "receipt", of: "R0121" }]);
});

test("a row that the readers put at two heights counts once", () => {
  const seen = pageOf(plain);
  const lower = {
    ...seen,
    words: seen.words.map((word) => ({
      ...word,
      top: word.top + 0.9,
      bottom: word.bottom + 0.9,
    })),
  };
  expect(photo(seen, lower).photo!.rows).toHaveLength(2);
});

describe("what the phone saw is kept after AI read the page", () => {
  const seen = pageOf([
    ...plain,
    total("Gross total", "150.00"),
    total("Advance paid", "50.00"),
    total("Balance", "100.00"),
  ]);
  const nameless = {
    ...seen,
    words: seen.words.filter(({ text }) => text !== "Urine Bag"),
  };
  const regional = swap(seen, "Urine Bag", "staf Afefd");
  const helped = (
    rows: ReadRow[],
    changes: Partial<ReadPage> = {},
  ): PageRecord => ({
    ...photo(nameless, regional),
    results: {
      O1: { ok: true, why: null },
      O3: { ok: true, why: null },
    },
    ai: byAi(rows, changes).ai,
  });
  const first = aiRow("Paracetamol 650mg Tab", { amount: "100.00" });

  test("S31.3 a regional line that AI says nothing of is still named", () => {
    expect(bill([helped([first])]).pages[0]!.unread).toEqual([
      { after: 1, reason: "language" },
    ]);
  });

  test("S31.3 it is not named twice, nor if AI read its amount", () => {
    const said = helped([first], {
      unread: [{ afterRow: 1, reason: "language" }],
    });
    expect(bill([said]).pages[0]!.unread).toHaveLength(1);
    const read = helped([first, aiRow("Urine Bag", { amount: "300.00" })]);
    expect(bill([read]).pages[0]!.unread).toEqual([]);
  });

  test("S33.3 a total that AI left out stays, and AI's own figure counts first", () => {
    const found = bill([helped([first], { totals: { gross: "160.00" } })]);
    expect(found.totals.credited?.value).toBe(5000);
    expect(found.totals.gross?.value).toBe(16000);
    // A page on which AI found no total is not given one.
    expect(bill([helped([first])]).totals).toEqual({});
  });
});

test("S30.2 a date that the family took out is told apart from one not read", () => {
  const pages = pdf([...top, ...plain]);
  expect(bill(pages).emptied).toEqual([]);
  expect(bill(pages, { admitted: null }).emptied).toEqual(["admitted"]);
});

describe("S33.3 discounts, tax and rounding below the lines", () => {
  // The lines come to 400.00.
  const shownFor = (...totals: [string, string][]) =>
    money(
      pdf(
        plain,
        totals.map(([name, amount]) => total(name, amount)),
      ),
    );

  test("a tax that is as large as the discount does not hide it", () => {
    const { discountInLines, after } = shownFor(
      ["Discount", "20.00"],
      ["Tax", "20.00"],
      ["Net payable", "400.00"],
    );
    expect(discountInLines).toBe(false);
    expect(after.discount?.value).toBe(2000);
  });

  test("a discount that is off already is known also if tax and rounding are added", () => {
    for (const rest of [
      [["Net payable", "420.00"]],
      [
        ["Round off", "3.00"],
        ["Net payable", "423.00"],
      ],
    ] as [string, string][][]) {
      const { discountInLines, after } = shownFor(
        ["Discount", "30.00"],
        ["Tax", "20.00"],
        ...rest,
      );
      expect(discountInLines).toBe(true);
      expect(after.discount).toBeUndefined();
    }
  });

  test("one that still has to come off is known with them too", () => {
    const { discountInLines, after } = shownFor(
      ["Discount", "30.00"],
      ["Tax", "20.00"],
      ["Net payable", "390.00"],
    );
    expect(discountInLines).toBe(false);
    expect(after.discount?.value).toBe(3000);
  });

  test("discounts on two pages are added up, and one that is printed twice counts once", () => {
    const first = [...plain, total("Hospital Discount", "30.00")];
    const next = [
      total("Pharmacy Discount", "20.00"),
      total("Net payable", "350.00"),
    ];
    const again = [total("Hospital Discount", "30.00"), ...next];
    for (const last of [next, again]) {
      expect(money(pdf(first, last)).after.discount?.value).toBe(5000);
      expect(
        money([photo(pageOf(first)), photo(pageOf(last))]).after.discount
          ?.value,
      ).toBe(5000);
    }
  });

  test("a discount for the whole bill on the next page is not added to its parts", () => {
    const first = [
      ...plain,
      total("Hospital Discount", "30.00"),
      total("Pharmacy Discount", "20.00"),
    ];
    for (const name of ["Total Discount", "Combined Discount"])
      expect(
        money(
          pdf(first, [total(name, "50.00"), total("Net payable", "350.00")]),
        ).after.discount?.value,
      ).toBe(5000);
  });

  test("the amount after a discount gives way to what is to be paid on the next page", () => {
    const pages = pdf(
      [
        ...plain,
        total("Hospital Discount", "30.00"),
        total("Amount after discount", "370.00"),
      ],
      [total("Tax", "20.00"), total("Net payable", "390.00")],
    );
    expect(money(pages).after.net?.value).toBe(39_000);
  });
});

test("S32.1 a charge that is named like a section, without a heading above it, is counted there", () => {
  const lines = [
    { name: "Description", amount: "Amount" },
    total("Paracetamol 650mg Tab", "100.00"),
    total("Pharmacy", "450.00"),
    total("Invented Thing", "20.00"),
  ];
  for (const pages of [pdf(lines), [photo(pageOf(lines))]])
    expect(
      bill(pages).pages[0]!.lines.map(({ text, category }) => [text, category]),
    ).toEqual([
      ["Paracetamol 650mg Tab", "medicines"],
      ["Pharmacy", "medicines"],
      ["Invented Thing", "admin_other"],
    ]);
});
