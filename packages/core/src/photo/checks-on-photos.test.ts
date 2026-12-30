import { describe, expect, test } from "vitest";
import { items } from "../items";
import { newBill, newPage, type PageRecord } from "../reading";
import type { Header, ReadPage } from "../schema";
import { cutOutOf } from "./cut-outs";
import { judge } from "./judge";
import {
  photoRecord,
  readOf,
  type MadeUpPage,
  type MadeUpRow,
  type MadeUpTotal,
} from "./made-up-photo";

// What the checks need on a photo, one by one (the table "What must be trusted" of the design). Every figure is made up.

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
type Head = Partial<{ paddle: Partial<Header>; tesseract: Partial<Header> }>;
/** A photo page, with what each reader has of the top of the page. */
function photo(
  page: MadeUpPage,
  {
    at = 1,
    head = {},
    printed = [at, 1],
    second = printed,
  }: {
    at?: number;
    head?: Head;
    printed?: (number | null)[];
    second?: (number | null)[];
  } = {},
): PageRecord {
  const record = photoRecord(page, at);
  for (const { reader, page } of record.photo!.headers) {
    const [printedPage, printedPages] = reader === "paddle" ? printed : second;
    Object.assign(page, {
      printedPage,
      printedPages,
      header: {
        hospital: null,
        admitted: null,
        discharged: null,
        billDate: null,
        billType: null,
        ...head[reader as keyof Head],
      },
    });
  }
  return record;
}
const judged = (...records: PageRecord[]) =>
  judge(newBill("t"), records, items)!;
const shown = (...records: PageRecord[]) =>
  judged(...records).findings.map(({ checkId }) => checkId);
const open = (...records: PageRecord[]) =>
  judged(...records).unconfirmed.map(({ checkId, what }) => [checkId, what]);

describe("S51.4 the dates of the stay", () => {
  const stay = { admitted: "2026-03-01", discharged: "2026-03-05" };
  /** Ten lines, and as many of them after the stay. */
  const late = (count: number) => ({
    rows: Array.from({ length: 10 }, (_, i) =>
      row(`Item ${"abcdefghij"[i]}`.repeat(2), 2, 30 + i, {
        from: i < count ? "2026-03-08" : "2026-03-03",
      }),
    ),
  });
  const both = { paddle: stay, tesseract: stay };

  test("both readers have them: a charge after the stay is a point", () => {
    expect(shown(photo(late(1), { head: both }))).toContain("LOS-03");
  });
  test("one reader has another date: the point is only listed", () => {
    const head = {
      paddle: stay,
      tesseract: { ...stay, discharged: "2026-03-08" },
    };
    const page = photo(late(1), { head });
    expect(shown(page)).not.toContain("LOS-03");
    expect(open(page)).toContainEqual(["LOS-03", "stay"]);
  });
  test("more than three lines outside the stay: could not check, because the stay can be misread", () => {
    expect(shown(photo(late(3), { head: both }))).toContain("LOS-03");
    const { findings, notRun } = judged(photo(late(4), { head: both }));
    expect(findings.map(({ checkId }) => checkId)).not.toContain("LOS-03");
    expect(notRun).toContainEqual(
      expect.objectContaining({ checkId: "LOS-03", reason: "dates_unknown" }),
    );
  });
});

describe("S51.5 a point about two lines needs both", () => {
  const cases: [string, (more?: MadeUpRow) => MadeUpPage][] = [
    [
      "RX-03",
      (more) => ({
        rows: [
          row("Tab Paracetamol 650mg", 10, 5, more),
          row("Tab Paracetamol 650mg", 10, 9),
        ],
      }),
    ],
    [
      "RM-02",
      (more) => ({
        rows: [
          row("Private Ward Bed", 3, 5000, { section: "Room", ...more }),
          row("Private Ward Bed", 3, 7000, { section: "Room" }),
        ],
      }),
    ],
    [
      "DUP-01",
      (more) => ({
        rows: [
          row("Dressing", 1, 85, { from: "2026-03-04", serial: 1, ...more }),
          row("Dressing", 1, 85, { from: "2026-03-04", serial: 2 }),
        ],
      }),
    ],
  ];
  test.each(cases)("%s", (checkId, page) => {
    expect(shown(photo(page()))).toContain(checkId);
    // The other line is as doubtful as the one that is charged more.
    const rate = page().rows[0]!.rate! + 1;
    const doubtful = photo(page({ tesseract: { rate } }));
    expect(shown(doubtful)).not.toContain(checkId);
    expect(open(doubtful).map(([id]) => id)).toContain(checkId);
  });
});

describe("S51.8 a point follows its weakest page", () => {
  /** A page of PDF text whose one row charges more than its quantity and rate. */
  const pdf = (rows: Parameters<typeof readOf>[0]): PageRecord => ({
    ...newPage(1, 2, "pdf"),
    results: { P1: { ok: true, why: null } },
    pdf: {
      why: null,
      noMoney: false,
      carry: {} as never,
      page: { ...readOf(rows), pdfCheck: "passed" } as ReadPage,
    },
  });
  const wrong = [
    {
      name: "Bandage",
      section: "Pharmacy",
      qty: "7",
      rate: "131.00",
      amount: "1463.00",
    },
  ];

  test("only PDF text behind it: the same wording as without photos", () => {
    const alone = judge(newBill("t"), [{ ...pdf(wrong), at: 1 }], items)!;
    const beside = judged(photo({ rows: [row("Gauze", 2, 75)] }), pdf(wrong));
    const [one] = alone.findings;
    const [two] = beside.findings.filter(({ checkId }) => checkId === "CAL-01");
    expect(two!.class).toBe(one!.class);
    expect(two!.cases[0]!.template).toBe(one!.cases[0]!.template);
  });

  test("a photo line behind it: Worth asking", () => {
    const { findings } = judged(
      photo({ rows: [row("Tab Paracetamol 650mg", 10, 5)] }),
      pdf([
        {
          name: "Tab Paracetamol 650mg",
          section: "Pharmacy",
          qty: "10",
          rate: "9.00",
          amount: "90.00",
        },
      ]),
    );
    expect(
      findings
        .filter(({ checkId }) => checkId === "RX-03")
        .map((one) => one.class),
    ).toEqual(["worth_asking"]);
  });
});

describe("S51.9 when a check says that it could not check", () => {
  const total = (name: MadeUpTotal["name"], value: number): MadeUpTotal => ({
    name,
    value,
  });
  test("a tax column that nobody could read: no sum with it", () => {
    // 7 x 131.00 is 917.00. The 1,463.00 can hold a tax that was not read.
    const page = photo({
      rows: [
        row("Bandage", 7, 131, { amount: 1463, tax: null }),
        row("Gauze", 2, 75, { tax: 5 }),
      ],
    });
    const { findings, notRun } = judged(page);
    expect(findings.map(({ checkId }) => checkId)).not.toContain("CAL-01");
    expect(notRun).toContainEqual(
      expect.objectContaining({ checkId: "CAL-01", lineIds: ["1.1"] }),
    );
  });
  test("no stay dates and no total: the checks that need them are named", () => {
    const { notRun } = judged(photo({ rows: [row("Gauze", 2, 75)] }));
    expect(notRun).toContainEqual(
      expect.objectContaining({ checkId: "LOS-03", reason: "dates_unknown" }),
    );
    const names = notRun.map(({ checkId }) => checkId);
    expect(names).toContain("CAL-07");
    const more = judged(
      photo({ rows: [row("Gauze", 2, 75)], totals: [total("gross", 150)] }),
    );
    expect(more.notRun.map(({ checkId }) => checkId)).toContain("CAL-07");
  });
});

describe("S51.11 whether every page is here", () => {
  const rows = [row("Bandage", 7, 131), row("Gauze", 2, 75)];
  // The lines come to 1,067.00.
  const page = { rows, totals: [{ name: "gross" as const, value: 5000 }] };
  const isPoint = (how: Parameters<typeof photo>[1]) =>
    shown(photo(page, how)).includes("CAL-03");

  test("both readers have the page number: the total above the rows is a point", () => {
    expect(isPoint({})).toBe(true);
  });
  test.each([
    ["one reader has it", { second: [null, null] }],
    ["they differ", { second: [1, 4] }],
    ["nobody has it", { printed: [null, null] }],
  ])("%s: could not check", (_, how) => {
    expect(isPoint(how)).toBe(false);
    const { notRun } = judged(photo(page, how));
    expect(notRun.map(({ checkId }) => checkId)).toContain("CAL-03");
  });
});

describe("S49.9 where a row is, on a page that AI read whole", () => {
  const names = ["Bandage", "Gauze", "Syringe", "Dressing", "Catheter"];
  const place = (i: number) => ({ top: 20 + i * 5, bottom: 22 + i * 5 });
  const ai = (places: (i: number) => { top: number; bottom: number }) => {
    const read = readOf(
      names.map((name) => ({ name, qty: "2", rate: "5.00", amount: "10.00" })),
    );
    return {
      ...read,
      rows: read.rows.map((row, i) => ({ ...row, ...places(i) })),
    };
  };
  const readByAi = (
    places: Parameters<typeof ai>[0],
    phone: PageRecord["photo"] = null,
  ): PageRecord => ({
    ...newPage(1, 1, "photo"),
    photo: phone,
    ai: ai(places),
    results: {
      O1: { ok: false, why: "no_columns" },
      O3: { ok: true, why: null },
    },
  });
  const partsOf = (record: PageRecord) => {
    const [page] = judged(record).seen!;
    const middle = page!.rows[2]!;
    return cutOutOf(page!, record, { want: "rows", ids: [middle.id] }, items)
      .parts;
  };

  test("AI's places, if they run from top to bottom and do not overlap", () => {
    const [part] = partsOf(readByAi(place))!;
    expect(part!.top).toBeLessThanOrEqual(20);
    expect(part!.bottom).toBeGreaterThanOrEqual(42);
  });
  test.each([
    ["not in order", (i: number) => place(4 - i)],
    ["on top of each other", () => ({ top: 20, bottom: 60 })],
  ])("they are %s: the whole page is sent", (_, places) => {
    expect(partsOf(readByAi(places))).toBeNull();
  });
  test("a reader of the phone saw the rows: its places count, whatever AI says", () => {
    const seen = photoRecord({
      rows: names.map((name) => row(name, 2, 5)),
    }).photo;
    const [part] = partsOf(readByAi((i) => place(4 - i), seen))!;
    // The made-up photo has its rows from 20% on, 2% apart.
    expect(part!.top).toBeLessThanOrEqual(20);
    expect(part!.bottom).toBeLessThan(35);
  });
});
