import { describe, expect, test } from "vitest";
import { toBill } from "../bill";
import { lineEdit, typedOf, withEdit, type TypedLine } from "../correction";
import { stayLines } from "../device-reading/header";
import { readPhotoPage } from "../device-reading/read-photo";
import { pageOf } from "../device-reading/made-up-page";
import { firstPage } from "../device-reading/rows";
import { items } from "../items";
import {
  newBill,
  type BillRecord,
  type LineEdit,
  type PageRecord,
} from "../reading";
import type { Header, ReadPage } from "../schema";
import { cutOutOf } from "./cut-outs";
import { isSameHeading } from "./drafts";
import { judge } from "./judge";
import {
  photoRecord,
  readOf,
  settled,
  short,
  type MadeUpPage,
  type MadeUpRow,
  type MadeUpTotal,
  withFirstRowByAi,
} from "./made-up-photo";

// What the third review of Stage 3 of F5 found. Each of these gave another answer before.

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
const total = (
  name: MadeUpTotal["name"],
  value: number,
  more: Partial<MadeUpTotal> = {},
): MadeUpTotal => ({ name, value, ...more });
/** A bill of one page that says so. */
const only = (page: MadeUpPage, at = 1): PageRecord => {
  const record = photoRecord(page, at);
  for (const { page } of record.photo!.headers)
    Object.assign(page, { printedPage: at, printedPages: 1 });
  return record;
};
const byAi = (record: PageRecord, ai: ReadPage): PageRecord => ({
  ...record,
  ai,
  results: { ...record.results, O3: { ok: true, why: null } },
});
const withCrop = (
  record: PageRecord,
  ids: string[],
  page: ReadPage,
): PageRecord => ({
  ...record,
  crops: [{ want: "rows", why: "rows_disagree", ids, around: ids, page }],
});
type Header1 = Partial<Header>;
/** What each reader of the phone sees at the top of the page. */
const withTop = (
  record: PageRecord,
  first: Header1,
  second: Header1 = first,
): PageRecord => {
  record.photo!.headers.forEach(({ page }, i) => {
    page.header = {
      hospital: null,
      city: null,
      admitted: null,
      discharged: null,
      billDate: null,
      billType: null,
      ...(i ? second : first),
    };
  });
  return record;
};
type Row = ReturnType<typeof row>;
const asAi = ({ name, section, qty, rate, amount }: Row, more = {}) => ({
  name,
  section: section ?? undefined,
  qty: String(qty),
  rate: rate!.toFixed(2),
  amount: amount!.toFixed(2),
  ...more,
});
const judged = (records: PageRecord[], bill: Partial<BillRecord> = {}) =>
  judge({ ...newBill("t"), ...bill }, records, items)!;
const shown = (...what: Parameters<typeof judged>) =>
  judged(...what).findings.map(({ checkId }) => checkId);
const listed = (...what: Parameters<typeof judged>) =>
  judged(...what).unconfirmed.map(({ checkId, what }) => `${checkId} ${what}`);
const targets = (...what: Parameters<typeof judged>) =>
  judged(...what).evidence.pages.get(1)!.targets;

// 7 x 131.00 is 917.00. No single slip of a figure explains 1,463.00.
const wrongSum = row("Bandage", 7, 131, { amount: 1463 });
const others = [row("Syringe", 3, 40), row("Gauze", 2, 75)];

describe("1, 2. the end of an interim bill", () => {
  const room = row("Room Rent", 5, 1000, { section: "Room Charges" });

  test("a bill date that one reader saw makes no point beside one that is sure", () => {
    const pages = [
      withTop(
        photoRecord({ rows: [room] }),
        {
          admitted: "2026-06-01",
          billDate: "2026-06-03",
          billType: "interim",
        },
        { admitted: "2026-06-01", billType: "interim" },
      ),
      withTop(photoRecord({ rows: others }, 2), { billDate: "2026-06-08" }),
    ];
    expect(judged(pages).checkBill.billDate).toBe("2026-06-08");
    expect(shown(pages)).toEqual([]);
  });

  test("one page says final: the point rests on the day of discharge, which nobody is sure of", () => {
    const first = {
      admitted: "2026-06-01",
      billDate: "2026-06-08",
      billType: "interim" as const,
    };
    const pages = [
      withTop(
        photoRecord({ rows: [room] }),
        { ...first, discharged: "2026-06-03" },
        first,
      ),
      withTop(photoRecord({ rows: others }, 2), { billType: "final" }),
    ];
    expect(shown(pages)).toEqual([]);
    expect(listed(pages)).toEqual(["LOS-01 stay"]);
  });
});

describe("3. a family sets only the name of a line right", () => {
  const edited = (
    records: PageRecord[],
    line: number,
    changes: Partial<TypedLine>,
    edits: LineEdit[] = [],
  ) => {
    const { lines } = toBill({ ...newBill("t"), edits }, records, items)
      .pages[0]!;
    const own = lines[line - 1]!;
    const done = lineEdit(records[0]!, own, { ...typedOf(own), ...changes });
    if (!("edit" in done)) throw new Error("not changed");
    return withEdit(edits, done.edit!);
  };
  const linesOf = (records: PageRecord[], edits: LineEdit[]) =>
    toBill({ ...newBill("t"), edits }, records, items).pages[0]!.lines;
  const misread = [
    withFirstRowByAi(
      photoRecord({
        rows: [row("Gauze", 5, 11.7, { amount: 53.5 }), row("Cotton", 2, 10)],
        totals: [total("subtotal", 78.5, { of: "Pharmacy" })],
      }),
      ...(["Gauze", "5", "11.70", "53.50"] as const),
    ),
  ];

  test("the amount that was worked out stays", () => {
    const [line] = linesOf(misread, edited(misread, 1, { text: "Gauze swab" }));
    expect(line).toMatchObject({
      text: "Gauze swab",
      amountPaise: 5850,
      readAs: { amount: 5350 },
      notClear: [],
    });
  });

  test("they set the rate right too: the amount is still the one they saved, and no longer sure", () => {
    const [line] = linesOf(misread, edited(misread, 1, { rate: "12.00" }));
    expect(line).toMatchObject({
      ratePaise: 1200,
      amountPaise: 5850,
      notClear: ["amount"],
    });
  });

  test("the row stays under the heading that the money gives it", () => {
    const records = [
      photoRecord({
        rows: [60, 40, 30, 20].map((amount, i) =>
          row(["Syringe", "Gauze", "Mask", "Cotton"][i]!, 1, amount),
        ),
        totals: [
          total("subtotal", 100, { of: "Pharmacy" }),
          total("subtotal", 50, { of: "Consumables" }),
        ],
      }),
    ];
    const sections = (edits: LineEdit[]) =>
      linesOf(records, edits).map(({ section }) => section);
    const before = sections([]);
    expect(before.slice(2)).toEqual(["Consumables", "Consumables"]);
    expect(sections(edited(records, 3, { text: "Face mask" }))).toEqual(before);
  });
});

describe("4, 5. a row that one reader of the phone missed", () => {
  const missed = { ...wrongSum, tesseract: null };
  const rows = [row("Bandage", 7, 131), ...others];
  const missedRight = { ...rows[0]!, tesseract: null };
  const ids = ["1.p0", "1.p1", "1.p2"];
  const page = (first: MadeUpRow, value: number): PageRecord =>
    only({
      rows: [first, ...others],
      totals: [
        total("subtotal", value, { of: "Pharmacy" }),
        total("gross", value),
      ],
    });

  test("AI has it too: its point is shown", () => {
    const crop = withCrop(
      photoRecord({ rows: [missed, ...others] }),
      ids,
      readOf([wrongSum, ...others].map((one) => asAi(one))),
    );
    expect(shown([crop])).toEqual(["CAL-01"]);
    expect(listed([crop])).toEqual([]);
  });

  test("and the total of its group can be checked", () => {
    const ai = readOf(rows.map((one) => asAi(one)));
    const withError = withCrop(page(missedRight, 1500), ids, ai);
    expect(shown([withError])).toEqual(["CAL-02"]);
    const correct = withCrop(page(missedRight, 1187), ids, ai);
    expect(shown([correct])).toEqual([]);
    expect(listed([correct])).toEqual([]);
  });

  test("the family set it right: it counts", () => {
    const record = page(missedRight, 1500);
    const [line] = toBill(newBill("t"), [record], items).pages[0]!.lines;
    const done = lineEdit(record, line!, {
      ...typedOf(line!),
      rate: "128.57",
      amount: "900.00",
    });
    const edits = withEdit([], (done as { edit: LineEdit }).edit);
    expect(shown([record], { edits })).toEqual(["CAL-02"]);
  });

  test("AI has seen the page without a row that both have: still no point about its group", () => {
    const record = byAi(
      page(rows[0]!, 1500),
      readOf(
        others.map((one) => asAi(one)),
        {
          subtotals: [{ section: "Pharmacy", amount: "1500.00" }],
          totals: { gross: "1500.00" },
        },
      ),
    );
    expect(shown([record])).toEqual([]);
  });
});

test("6. a tax of 0% is none, whoever read it", () => {
  const seen = pageOf([
    {
      no: "#",
      name: "Particulars",
      qty: "Qty",
      rate: "Rate",
      mrp: "GST",
      amount: "Amount",
    },
    ...[1, 2, 3].map((no) => ({
      no: String(no),
      name: `Gauze ${"abc"[no - 1]}`,
      qty: "1",
      rate: "9.00",
      mrp: "0%",
      amount: "9.00",
    })),
  ]);
  const { rows } = readPhotoPage(
    { paddle: seen, tesseract: seen },
    null,
    firstPage,
  );
  expect(rows[0]!.numbers.tax).toEqual([
    { reader: "paddle", value: 0 },
    { reader: "tesseract", value: 0 },
  ]);
});

test("7. one wrong letter in a short word is still the same heading", () => {
  for (const [a, b] of [
    ["Room Charges", "Roon Charges"],
    ["Drugs Consumables", "Orugs Consumables"],
  ] as const)
    expect(isSameHeading(a, b), a).toBe(true);
  for (const [a, b] of [
    ["Radiology Charges", "Cardiology Charges"],
    ["OT Charges", "CT Charges"],
    ["Major Surgery", "Minor Surgery"],
  ] as const)
    expect(isSameHeading(a, b), a).toBe(false);
});

test("8. a receipt without a number is not the one with a number", () => {
  const page = {
    rows: [row("Gauze", 1, 500)],
    totals: [total("receipt", 5000, { of: "R101" })],
  };
  const ai = readOf([{ name: "Gauze", amount: "500.00" }], {
    receipts: ["3000.00", "5000.00"].map((amount) => ({
      ref: "",
      date: null,
      amount,
    })),
  });
  const [seen] = settled([page], [{ reader: "ai_1", page: ai, only: null }]);
  expect(
    seen!.totals.map(({ of, figure }) => `${of} ${short(figure)}`),
  ).toEqual(["R101 5000 read_twice", " 3000 read_once"]);
});

test("9. the second look comes to the same as the parts of the discount: they are sure", () => {
  const page = {
    rows: [row("Gauze", 1, 5000)],
    totals: [100, 150].map((value, i) =>
      total("discount", value, { part: `Part ${i}` }),
    ),
  };
  const ai = (discount: string) =>
    readOf([{ name: "Gauze", amount: "5000.00" }], { totals: { discount } });
  const [seen] = settled(
    [page],
    [
      { reader: "ai_1", page: ai("300.00"), only: null },
      {
        reader: "ai_2",
        page: ai("250.00"),
        only: { want: "totals", ids: ["1.t0", "1.t1"] },
      },
    ],
  );
  expect(seen!.totals.map(({ figure }) => short(figure))).toEqual([
    "100 read_twice",
    "150 read_twice",
  ]);
});

test("10. a tax that only AI read stays in every version of the bill", () => {
  const ai = readOf([asAi(row("Gauze", 10, 100))], {
    totals: { gross: "1000.00", tax: "80.00", net: "1080.00" },
  });
  const again = readOf([], { totals: { gross: "1000.00", net: "1080.00" } });
  const judgedNow = judged([byAi(only({ rows: [] }), ai)], {
    looks: [
      {
        page: 1,
        want: "totals",
        why: "total_doubtful",
        ids: [],
        look: "check",
        file: 0,
        at: 1,
        around: [],
        state: "read",
        reading: again,
      },
    ],
  });
  expect(judgedNow.unconfirmed).toEqual([]);
  expect(judgedNow.evidence.doubtful).toEqual([]);
});

test("11. a gap below a row that one reader missed does not move to the top of the page", () => {
  const rooms = [row("Bandage", 7, 131), ...others].map((one) => ({
    ...one,
    section: "Room Charges",
  }));
  const last = [row("Mask", 2, 5), row("Cotton", 2, 10)];
  const record = byAi(
    only({
      rows: [...rooms, last[1]!],
      totals: [total("subtotal", 1500, { of: "Room Charges" })],
    }),
    readOf(
      [...rooms, ...last].map((one) => asAi(one)),
      {
        subtotals: [{ section: "Room Charges", amount: "1500.00" }],
        unread: [{ afterRow: 4, reason: "language" }],
      },
    ),
  );
  expect(shown([record])).toContain("CAL-02");
});

describe("12, 13, 16. the dates of the stay", () => {
  const room = (qty: number, more: MadeUpRow = {}) =>
    row("Room Rent", qty, 1000, { section: "Room Charges", ...more });

  test("no row has a date, and a possible point is about the days: they are asked about", () => {
    const record = withTop(
      photoRecord({ rows: [room(8)] }),
      { admitted: "2026-06-01", discharged: "2026-06-04" },
      { admitted: "2026-06-02", discharged: "2026-06-04" },
    );
    expect(listed([record])).toEqual(["LOS-01 stay"]);
    expect(targets([record]).map(({ want }) => want)).toEqual(["dates"]);
  });

  test("an interim bill needs no day of discharge", () => {
    const rows = [room(2, { from: "2026-06-01" })];
    const top = { admitted: "2026-06-01", billType: "interim" as const };
    const sure = withTop(photoRecord({ rows }), {
      ...top,
      billDate: "2026-06-03",
    });
    expect(targets([sure])).toEqual([]);

    const doubtful = withTop(
      photoRecord({ rows }),
      { ...top, billDate: "2026-06-03" },
      { ...top, billDate: "2026-06-08" },
    );
    expect(targets([doubtful]).map(({ want }) => want)).toEqual(["dates"]);
    const { seen } = judged([doubtful]);
    const cut = cutOutOf(
      seen![0]!,
      doubtful,
      { want: "dates", ids: ["stay"] },
      items,
    );
    expect(cut.items).toEqual(["Date of admission", "Bill date"]);
    // What AI says of it counts.
    const read = readOf([]);
    read.header = {
      hospital: null,
      city: null,
      admitted: "2026-06-01",
      discharged: null,
      billDate: "2026-06-08",
      billType: null,
    };
    const after = {
      ...doubtful,
      crops: [
        {
          want: "dates" as const,
          why: "dates_doubtful" as const,
          ids: ["stay"],
          around: [],
          page: read,
        },
      ],
    };
    expect(judged([after]).seen![0]!.billDate).toMatchObject({
      value: "2026-06-08",
      trust: "read_twice",
    });
  });

  test("a charge for the admission is not where the dates are", () => {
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
    const layout = {
      lines: [
        line(10, "D0te of Adm1ssion", "01-06-2026"),
        line(12, "Date of discharge", "06-06-2026"),
        line(30, "Description", "Amount"),
        line(33, "Admission Charges", "500.00"),
        line(36, "Gauze", "20.00"),
      ],
      tables: [{ from: 3, heading: 1, columns: [] }],
    };
    expect(
      stayLines(layout as never).map(({ field, lines }) => [
        field,
        lines[0]!.top,
      ]),
    ).toEqual([["discharged", 12]]);

    // Where one of the two was not found, the top of the page is in the picture too.
    const record = photoRecord({ rows: others });
    record.photo!.places = {
      headings: [],
      stay: [{ field: "discharged", top: 40, bottom: 42 }],
    };
    const { parts } = cutOutOf(
      judged([record]).seen![0]!,
      record,
      { want: "dates", ids: ["stay"] },
      items,
    );
    expect(parts![0]).toEqual({ top: 0, bottom: 25 });
    expect(parts).toHaveLength(2);
  });
});

test.each(["discount", "tax"] as const)(
  "14. a %s of a line that one reader saw is asked about",
  (name) => {
    const record = photoRecord({
      rows: [
        { ...wrongSum, [name]: 10, tesseract: { [name]: null } },
        ...others,
      ],
    });
    expect(listed([record])).toEqual([`CAL-01 ${name}`]);
    expect(targets([record])).toMatchObject([{ want: "rows", ids: ["1.p0"] }]);
  },
);

describe("15. the possible points of the first look", () => {
  test("name the line as it is shown", () => {
    const record = photoRecord({
      rows: [
        others[0]!,
        { ...others[1]!, tesseract: null },
        { ...wrongSum, paddle: { amount: 917 } },
      ],
    });
    const { possible } = judged([record]);
    expect(possible).toMatchObject([
      {
        lineIds: ["1.3"],
        places: [{ page: 1, at: 3 }],
        cases: [{ values: { place: "Page 1, line 3" } }],
      },
    ]);
  });

  test("two readings of one point are not added up", () => {
    const room = (qty: number, more: MadeUpRow = {}) =>
      row("Room Rent", qty, 1000, { section: "Room Charges", ...more });
    const record = withTop(
      photoRecord({
        rows: [
          room(2),
          room(3, { tesseract: { qty: 4, amount: 4000 } }),
          room(2, { tesseract: null }),
        ],
      }),
      { admitted: "2026-06-01", discharged: "2026-06-04" },
    );
    const days = judged([record]).possible.filter(
      ({ key }) => key === "LOS-01 Room days",
    );
    expect(days).toHaveLength(1);
    expect(days[0]!.cases).toHaveLength(1);
  });
});
