import { toBill } from "./bill";
import { items } from "./items";
import { describe, expect, test } from "vitest";
import { isRightWhy } from "./api";
import { joinHalves } from "./halves";
import { toReadPage } from "./read-page-shape";
import { carryTo, isTooSlow, newBill, newPage, statusOf } from "./reading";
import type { ReadPage, ReadRow } from "./schema";

const row = (no: number, changes: Partial<ReadRow> = {}): ReadRow => ({
  section: "PHARMACY",
  serial: no,
  text: `Tablet ${"abcdefghijklmnop"[no]!.repeat(4)}`,
  from: null,
  to: null,
  qty: "1.5",
  unit: "strip",
  rate: "10.00",
  mrp: null,
  amount: `${no}5.00`,
  discount: null,
  tax: null,
  top: null,
  bottom: null,
  ...changes,
});
const page = (rows: ReadRow[], changes: Partial<ReadPage> = {}): ReadPage => ({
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
});

describe("S26.9 two halves of a long page", () => {
  const rows = (from: number, to: number, changes: Partial<ReadRow> = {}) =>
    Array.from({ length: to - from + 1 }, (_, i) => row(from + i, changes));

  test("shared rows are kept once, also if they look a little different", () => {
    const lower = rows(4, 9, { section: null });
    lower[1] = { ...lower[1]!, text: "Tablet ffff.", serial: null };
    const joined = joinHalves(
      page(rows(1, 6), { totals: { gross: "1.00" }, printedPage: 3 }),
      page(lower, {
        totals: { net: "2.00" },
        subtotals: [{ section: "PHARMACY", amount: "9.00" }],
        unread: [{ afterRow: 4, reason: "blurred" }],
      }),
    )!;
    expect(joined.rows.map(({ serial }) => serial)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9,
    ]);
    // Its heading is only in the upper half.
    expect(joined.rows.at(-1)!.section).toBe("PHARMACY");
    expect(joined).toMatchObject({
      printedPage: 3,
      totals: { gross: "1.00", net: "2.00" },
      unread: [{ afterRow: 7 }],
    });
  });

  test("two equal rows on the bill stay two", () => {
    const same = row(1, { serial: null });
    const joined = joinHalves(
      page([same, same, row(2), row(3)]),
      page([row(2), row(3), row(4)]),
    )!;
    expect(joined.rows).toHaveLength(5);
  });

  test("one shared row proves nothing if the rows have no numbers", () => {
    const [a, b, c] = [1, 2, 3].map((no) => row(no, { serial: null }));
    const other = { ...b!, text: "Syringe" };
    // They share a, b and a, but the one in the middle was read differently.
    expect(
      joinHalves(page([c!, a!, b!, a!]), page([a!, other, a!, c!])),
    ).toBeNull();
    expect(
      joinHalves(page([a!, b!, c!]), page([b!, c!, a!]))?.rows,
    ).toHaveLength(4);
    expect(joinHalves(page(rows(1, 3)), page(rows(3, 5)))?.rows).toHaveLength(
      5,
    );
  });

  test("receipts without a number are not taken for one receipt", () => {
    const one = { ref: "", date: "2026-10-07", amount: "500.00" };
    const two = { ...one, amount: "900.00" };
    const joined = joinHalves(
      page(rows(1, 3), { receipts: [one, two] }),
      page(rows(3, 5), { receipts: [two] }),
    )!;
    expect(joined.receipts).toEqual([one, two]);
  });

  test("a receipt that both halves show is kept once, however it was read", () => {
    const full = { ref: "R0121", date: "2026-10-07", amount: "5,000.00" };
    const less = { ref: "R0121", date: null, amount: "5000.00" };
    for (const [a, b] of [
      [full, less],
      [less, full],
    ])
      expect(
        joinHalves(
          page(rows(1, 3), { receipts: [a!] }),
          page(rows(3, 5), { receipts: [b!] }),
        )!.receipts,
      ).toEqual([full]);
  });

  test("a receipt without a number is one, also if only one half shows its date", () => {
    const full = { ref: "", date: "2026-10-07", amount: "500.00" };
    const less = { ref: "", date: null, amount: "500.00" };
    const receiptsOf = (a: (typeof less | typeof full)[], b: typeof a) =>
      joinHalves(
        page(rows(1, 3), { receipts: a }),
        page(rows(3, 5), { receipts: b }),
      )!.receipts;
    expect(receiptsOf([full], [less])).toEqual([full]);
    expect(receiptsOf([less], [full])).toEqual([full]);
    // Two equal payments in one half are two.
    expect(receiptsOf([less, less], [less])).toEqual([less, less]);
  });

  test("without a shared row they are not joined", () => {
    expect(joinHalves(page(rows(1, 3)), page(rows(5, 8)))).toBeNull();
    expect(joinHalves(page([]), page(rows(1, 2)))).toBeNull();
  });
});

describe("S26.8 what AI gives is checked before it is used", () => {
  const good = page([row(1)], {
    header: {
      hospital: "Made-up Hospital",
      city: null,
      admitted: "2026-10-07",
      discharged: null,
      billDate: null,
      billType: "final",
    },
    totals: { gross: "10.00" },
    receipts: [{ ref: "R1", date: null, amount: "5.00" }],
    unread: [{ afterRow: 1, reason: "language" }],
  });

  test("a right page stays as it is, and unknown fields are dropped", () => {
    expect(toReadPage(JSON.parse(JSON.stringify(good)))).toEqual(good);
    const more = {
      ...good,
      patient: "Made Up",
      rows: [{ ...row(1), uhid: 1 }],
    };
    expect(toReadPage(more)).toEqual({ ...good, rows: [row(1)] });
  });

  test.each<[string, unknown]>([
    ["nothing", undefined],
    ["a text", "page"],
    ["rows that are no list", { ...good, rows: {} }],
    ["a row that is a text", { ...good, rows: ["Tablet"] }],
    [
      "an amount as a number",
      { ...good, rows: [row(1, { amount: 5 as never })] },
    ],
    ["a total as a number", { ...good, totals: { gross: 5 } }],
    ["no isBill", { ...good, isBill: undefined }],
  ])("%s is refused", (_, value) => {
    expect(toReadPage(value)).toBeNull();
  });
});

test("S23.3 the 4 minutes are planned after two pages", () => {
  const bill = newBill("r");
  const after = (photoPages: number, seconds: number, timeouts = 0) =>
    isTooSlow({ ...bill, photoPages, deviceMs: seconds * 1000, timeouts });
  expect(after(0, 0)).toBe(false);
  expect(after(1, 200)).toBe(false); // one page says little
  expect(after(7, 210)).toBe(false);
  expect(after(8, 240)).toBe(true);
  expect(after(6, 211)).toBe(true); // the next one would not fit
  expect(after(2, 90, 2)).toBe(true); // S23.2
});

test("a page that was not read does not hide where the bill was", () => {
  const first = {
    ...newPage(1, 1, "photo"),
    ai: page([row(1), row(2)]),
    results: { O3: { ok: true, why: null } },
  };
  const lost = newPage(2, 1, "photo");
  expect(carryTo([first, lost, lost], 1)).toMatchObject({
    section: "PHARMACY",
    serial: 2,
  });
  expect(carryTo([first, lost, lost], 2)).toMatchObject({
    section: "PHARMACY",
    serial: null,
  });
  expect(carryTo([lost, lost], 1).serial).toBeNull();
});

test("a line is shown in paise and thousandths, and an unreadable figure stays empty", () => {
  const read = {
    ...newPage(1, 1, "photo"),
    ai: page([row(1, { rate: "l0.OO?" })]),
    results: { O3: { ok: true, why: null } },
  };
  expect(toBill(newBill("r"), [read], items).pages[0]!.lines).toEqual([
    expect.objectContaining({
      serial: 1,
      section: "PHARMACY",
      category: "medicines",
      itemId: null,
      text: "Tablet bbbb",
      qtyMilli: 1500,
      unit: "strip",
      ratePaise: null,
      amountPaise: 1500,
      notClear: [],
    }),
  ]);
  expect(statusOf(newBill("r"), read, 1)).toBe("read");
});

test("S25.8 each reason belongs to its own looks", () => {
  expect(isRightWhy("first", "text", "no_columns")).toBe(true);
  expect(isRightWhy("retake", "text", "no_columns")).toBe(false);
  expect(isRightWhy("first", "image", "incomplete_text")).toBe(false);
  expect(isRightWhy("half", "image", "too_slow")).toBe(true);
  expect(isRightWhy("check", "image", "rows_disagree")).toBe(true);
  expect(isRightWhy("again", "image", "confirm")).toBe(true);
  expect(isRightWhy("first", "image", "confirm")).toBe(false);
});

test("S26.9 a line that both halves could not read is named once", () => {
  const upper = page([row(1), row(2), row(3), row(4)], {
    unread: [{ afterRow: 3, reason: "language" }],
  });
  const lower = page([row(3), row(4), row(5)], {
    unread: [{ afterRow: 1, reason: "language" }],
  });
  expect(joinHalves(upper, lower)!.unread).toEqual([
    { afterRow: 3, reason: "language" },
  ]);
});
