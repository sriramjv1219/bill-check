import { expect, test } from "vitest";
import { toBill } from "../bill";
import { lineEdit, typedOf, withEdit, type TypedLine } from "../correction";
import { stayLines } from "../device-reading/header";
import { items } from "../items";
import { newBill, type LineEdit } from "../reading";
import type { Header } from "../schema";
import { cutOutOf } from "./cut-outs";
import { judge } from "./judge";
import { photoRecord, withFirstRowByAi, type MadeUpRow } from "./made-up-photo";

// What the review of Stage 4 of F5 found in packages/core. Each of these gave another answer before.

const row = (
  name: string,
  qty: number,
  rate: number,
  more: MadeUpRow = {},
) => ({
  name,
  section: "Pharmacy",
  qty,
  rate,
  amount: Math.round(qty * rate * 100) / 100,
  ...more,
});

test("4. S49.8 S49.11 an interim bill asks for its bill date, whichever page says that it is one", () => {
  const top = (at: number, first: Partial<Header>, second = first) => {
    const record = photoRecord({ rows: [row("Gauze", 2, 75)] }, at);
    for (const { reader, page } of record.photo!.headers)
      page.header = {
        hospital: null,
        city: null,
        admitted: null,
        discharged: null,
        billDate: null,
        billType: null,
        ...(reader === "paddle" ? first : second),
      };
    return record;
  };
  const pages = [
    top(1, { billType: "interim", admitted: "2026-06-01" }),
    top(2, { billDate: "2026-06-03" }, { billDate: "2026-06-08" }),
  ];
  const seen = judge(newBill("t"), pages, items)!.seen!;
  const cut = cutOutOf(
    seen[1]!,
    pages[1]!,
    { want: "dates", ids: ["stay"] },
    items,
    seen,
  );
  expect(cut.items).toEqual(["Date of admission", "Bill date"]);
});

test("5. S49.8 the number of the admission is not where its date is", () => {
  const line = (top: number, ...texts: string[]) => ({
    top,
    bottom: top + 1.5,
    pieces: texts.map((text, i) => ({
      text,
      left: 10 + i * 30,
      right: 30 + i * 30,
      top,
      bottom: top + 1.5,
    })),
  });
  const lines = [
    line(5, "Admission No: IP/1234"),
    line(8, "Patient", "Test Person"),
    line(14, "D0te of Adm1ssion", "01-06-2026"),
    line(17, "Date of discharge", "06-06-2026"),
  ];
  const found = stayLines({ lines, tables: [] } as never);
  expect(found.map(({ field }) => field)).toEqual(["discharged"]);
});

test.each([
  "Admission IP No",
  "Admission #",
  "Admission Time",
  "Admission / Registration No",
  "Discharge Summary No",
])("5. S49.8 nor is %s", (label) => {
  const line = (top: number, ...texts: string[]) => ({
    top,
    bottom: top + 1.5,
    pieces: texts.map((text, i) => ({
      text,
      left: 10 + i * 30,
      right: 30 + i * 30,
      top,
      bottom: top + 1.5,
    })),
  });
  const fields = (...lines: unknown[]) =>
    stayLines({ lines, tables: [] } as never).map(({ field }) => field);
  expect(fields(line(5, label, "12"), line(8, "Patient", "Test"))).toEqual([]);
  // These say that they are a date, which nobody could read.
  for (const own of ["Admission No / Date", "Admission Date & Time"])
    expect(fields(line(5, own, "IP1 / 0l-x6-2026"))).toEqual(["admitted"]);
});

const setIn =
  (records: ReturnType<typeof photoRecord>[]) =>
  (at: number, change: Partial<TypedLine>, edits: LineEdit[]) => {
    const line = toBill({ ...newBill("t"), edits }, records, items).pages[0]!
      .lines[at - 1]!;
    const done = lineEdit(records[0]!, line, { ...typedOf(line), ...change });
    if (!("edit" in done)) throw new Error("not a correction");
    return withEdit(edits, done.edit);
  };

test("a correction that is taken back is gone, also if a sum worked out another amount since", () => {
  const records = [
    photoRecord({
      rows: [row("Gauze", 5, 11.7, { amount: 63.5 }), row("Cotton", 2, 10)],
      totals: [{ name: "subtotal", value: 78.5, of: "Pharmacy" }],
    }),
  ];
  const set = setIn(records);
  const named = set(1, { text: "Gauze swab" }, []);
  const both = set(2, { rate: "7.50", amount: "15.00" }, named);
  const one = set(1, { text: "Gauze" }, both);
  expect(one.map(({ line }) => line)).toEqual([2]);
  expect(set(2, { rate: "10.00", amount: "20.00" }, one)).toEqual([]);
});

test("6. a sum that is gone does not come back over an amount that both readers have", () => {
  const records = [
    withFirstRowByAi(
      photoRecord({
        rows: [row("Gauze", 5, 11.7, { amount: 53.5 }), row("Cotton", 2, 10)],
        totals: [{ name: "subtotal", value: 78.5, of: "Pharmacy" }],
      }),
      ...(["Gauze", "5", "11.70", "53.50"] as const),
    ),
  ];
  const lines = (edits: LineEdit[]) =>
    toBill({ ...newBill("t"), edits }, records, items).pages[0]!.lines;
  const set = (at: number, change: Partial<TypedLine>, edits: LineEdit[]) => {
    const line = lines(edits)[at - 1]!;
    const done = lineEdit(records[0]!, line, { ...typedOf(line), ...change });
    if (!("edit" in done)) throw new Error("not a correction");
    return withEdit(edits, done.edit as LineEdit);
  };
  const named = set(1, { text: "Gauze swab" }, []);
  expect(lines(named)[0]!.amountPaise).toBe(5850);
  // 53.50 + 25.00 is the printed 78.50.
  const both = set(2, { rate: "12.50", amount: "25.00" }, named);
  expect(lines(both)[0]).toMatchObject({ amountPaise: 5350, notClear: [] });
});
