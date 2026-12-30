import { describe, expect, test } from "vitest";
import type { ReadPage } from "../schema";
import {
  photoRecord,
  readOf,
  seenOf,
  short,
  type MadeUpPage,
  type MadeUpTotal,
} from "./made-up-photo";
import { seePage } from "./see-page";
import type { AiReading } from "./types";

// What AI's answer adds to the totals, dates and gaps of a page that the phone read.

const rows = [
  { name: "Gauze swab", qty: 5, rate: 10, amount: 50 },
  { name: "Syringe", qty: 2, rate: 10, amount: 20 },
];
const aiRows = [
  { name: "Gauze swab", qty: "5", rate: "10.00", amount: "50.00" },
  { name: "Syringe", qty: "2", rate: "10.00", amount: "20.00" },
];
const whole = (more: Partial<ReadPage>, read = aiRows): AiReading => ({
  reader: "ai_1",
  page: readOf(read, more),
  only: null,
});
const look = (
  want: "totals" | "dates" | "rows",
  more: Partial<ReadPage>,
): AiReading => ({
  reader: "ai_2",
  page: readOf([], more),
  only: { want, ids: [] },
});
const page = (more: Partial<MadeUpPage>, ...ai: AiReading[]) =>
  seenOf([{ rows, ...more }], ai)[0]!;
const totals = (list: MadeUpTotal[], ...ai: AiReading[]) =>
  page({ totals: list }, ...ai).totals.map(
    ({ name, of, part, figure }) => `${of ?? part ?? name}: ${short(figure)}`,
  );

describe("S46.2 S46.3 the totals of a page", () => {
  const gross = { name: "gross" as const, value: 70, second: 76 };

  test("AI settles a total on which the readers differ", () => {
    expect(
      totals([gross], look("totals", { totals: { gross: "70.00" } })),
    ).toEqual(["gross: 70 read_twice"]);
  });
  test("a total that only AI has is read once", () => {
    expect(totals([], whole({ totals: { gross: "70.00" } }))).toEqual([
      "gross: 70 read_once",
    ]);
  });
  test("a cut-out of rows says nothing about the totals", () => {
    expect(
      totals([gross], look("rows", { totals: { gross: "70.00" } })),
    ).toEqual(["gross: 70 disputed"]);
  });
  test("the second gross of a bill is what AI calls the amount to pay", () => {
    expect(
      totals(
        [gross, { name: "gross", value: 65, second: null }],
        whole({ totals: { gross: "70.00", net: "65.00" } }),
      ),
    ).toEqual(["gross: 70 read_twice", "gross: 65 read_twice"]);
  });
  test("one discount of AI speaks for several only if they come to the same", () => {
    const parts: MadeUpTotal[] = [
      { name: "discount", part: "hospital discount", value: 5, second: null },
      { name: "discount", part: "staff discount", value: 3, second: null },
    ];
    const read = (discount: string) =>
      totals(parts, whole({ totals: { discount } }));
    expect(read("8.00")).toEqual([
      "hospital discount: 5 read_twice",
      "staff discount: 3 read_twice",
    ]);
    expect(read("9.00")).toEqual([
      "hospital discount: 5 read_once",
      "staff discount: 3 read_once",
    ]);
    expect(
      totals(parts.slice(0, 1), whole({ totals: { discount: "5.00" } })),
    ).toEqual(["hospital discount: 5 read_twice"]);
  });
  test("subtotals are found by their section, also with a wrong letter, and never by another number", () => {
    const list: MadeUpTotal[] = [
      { name: "subtotal", of: "Pharmacy", value: 70, second: null },
      { name: "subtotal", of: "Ward 1", value: 50, second: null },
    ];
    expect(
      totals(
        list,
        whole({
          subtotals: [
            { section: "PHARMACV", amount: "70.00" },
            { section: "Ward 2", amount: "50.00" },
          ],
        }),
      ),
    ).toEqual([
      "Pharmacy: 70 read_twice",
      "Ward 1: 50 read_once",
      "Ward 2: 50 read_once",
    ]);
  });
  test("receipts are found by their number, otherwise by amount and date", () => {
    const list: MadeUpTotal[] = [
      { name: "receipt", of: "R 101", value: 30, second: null },
      { name: "receipt", of: "R 102", value: 40, second: null },
    ];
    expect(
      totals(
        list,
        whole({
          receipts: [
            { ref: "R101", date: null, amount: "30.00" },
            { ref: "R1O2", date: null, amount: "40.00" },
            { ref: "R103", date: null, amount: "90.00" },
          ],
        }),
      ),
    ).toEqual([
      "R 101: 30 read_twice",
      "R 102: 40 read_twice",
      "R103: 90 read_once",
    ]);
  });
  test("two labels for one line are two totals, each with one reading", () => {
    const record = photoRecord({
      rows,
      totals: [{ name: "gross", value: 70 }],
    });
    record.photo!.totals[0]!.other = { name: "net", of: null, date: null };
    expect(
      seePage(1, record, [], null, () => false).totals.map(
        ({ name, figure }) => `${name}: ${short(figure)}`,
      ),
    ).toEqual(["gross: 70 read_once", "net: 70 read_once"]);
  });
});

test("S46.1 the stay dates need two readings", () => {
  const stay = (...ai: AiReading[]) => {
    const { admitted } = page({}, ...ai);
    return `${admitted.value} ${admitted.trust}`;
  };
  const header = {
    hospital: null,
    city: null,
    admitted: "2026-06-03",
    discharged: null,
    billDate: null,
    billType: null,
  };
  expect(stay()).toBe("null read_once");
  expect(stay(whole({ header }))).toBe("2026-06-03 read_once");
  expect(stay(whole({ header }), look("dates", { header }))).toBe(
    "2026-06-03 read_twice",
  );
  expect(stay(whole({ header }), look("rows", { header }))).toBe(
    "2026-06-03 read_once",
  );
});

describe("S50.6 a row that nobody could read", () => {
  test("a gap of the phone stays, also after AI saw nothing there", () => {
    expect(page({ gaps: [1] }, whole({})).gaps).toEqual([
      { after: "1.p0", reason: "other" },
    ]);
  });
  test("and goes if AI has the row", () => {
    const read = aiRows.toSpliced(1, 0, {
      name: "Cannula",
      qty: "1",
      rate: "9.00",
      amount: "9.00",
    });
    const seen = page({ gaps: [1] }, whole({}, read));
    expect(seen.gaps).toEqual([]);
    expect(seen.rows).toHaveLength(3);
  });
  test("a row that AI names as not read is a gap at its place", () => {
    const unread = [
      { afterRow: 1, reason: "blurred" as const },
      { afterRow: 99, reason: "language" as const },
    ];
    expect(page({}, whole({ unread })).gaps).toEqual([
      { after: "1.p0", reason: "other" },
      { after: "1.p1", reason: "language" },
    ]);
  });
  test("a photo that ends too early, and a page that nobody finished", () => {
    const record = photoRecord({ rows });
    const see = (more: Partial<typeof record>) =>
      seePage(1, { ...record, ...more }, [], null, () => false);
    const gaps = (more: Partial<typeof record>) => see(more).gaps;
    const isUnfinished = (more: Partial<typeof record>) =>
      see(more).isUnfinished;
    expect(gaps({})).toEqual([]);
    expect(gaps({ cutOff: true })).toEqual([
      { after: "1.p1", reason: "other" },
    ]);
    expect(gaps({ results: {} })).toEqual([]);
    expect(isUnfinished({ results: {} })).toBe(true);
    expect(isUnfinished({})).toBe(false);
  });
  test("a row in another language is seen and not read, unless AI can read it", () => {
    const record = photoRecord({ rows: [rows[0]!, { ...rows[1]!, name: "" }] });
    const seen = (ai: AiReading[]) => seePage(1, record, ai, null, () => false);
    expect(seen([]).gaps).toEqual([{ after: "1.p0", reason: "language" }]);
    expect(seen([]).rows).toHaveLength(1);
    expect(seen([whole({})]).rows).toHaveLength(2);
    const hindi = [aiRows[0]!, { ...aiRows[1]!, name: "ड्रेसिंग शुल्क" }];
    expect(seen([whole({}, hindi)]).gaps).toEqual([
      { after: "1.p0", reason: "language" },
    ]);
  });
});

test("a page that AI calls no bill counts for nothing", () => {
  const record = photoRecord({ rows });
  record.results.O3 = { ok: true, why: null };
  const {
    rows: none,
    totals,
    gaps,
  } = seePage(1, record, [], null, () => false);
  expect({ none, totals, gaps }).toEqual({ none: [], totals: [], gaps: [] });
});

test("S46.9 S48.1 a page of PDF text keeps its order, its gaps, and the parts of a discount", () => {
  const read = readOf(aiRows, {
    unread: [
      { afterRow: 0, reason: "blurred" },
      { afterRow: 1, reason: "language" },
    ],
    totals: { gross: "70.00", discount: "8.00" },
    parts: [
      { name: "discount", label: "staff discount", amount: "3.00" },
      { name: "discount", label: "hospital discount", amount: "5.00" },
    ],
    receipts: [{ ref: "R1", date: null, amount: "10.00" }],
    subtotals: [{ section: "Pharmacy", amount: "70.00" }],
  });
  read.rows[1]!.text = "ड्रेसिंग शुल्क";
  const record = {
    ...photoRecord({ rows: [] }),
    handledAs: "pdf" as const,
    results: { P1: { ok: true, why: null } },
    pdf: { page: read, noMoney: false } as never,
  };
  const seen = seePage(1, record, [], "Pharmacy", () => false);
  expect(seen.rows.map(({ section }) => section.value)).toEqual(["Pharmacy"]);
  expect(seen.gaps).toEqual([
    { after: null, reason: "other" },
    { after: "1.p0", reason: "language" },
    { after: "1.p0", reason: "language" },
  ]);
  expect(
    seen.totals.map(({ name, figure }) => `${name}: ${short(figure)}`),
  ).toEqual([
    "gross: 70 exact_text",
    "discount: 3 exact_text",
    "discount: 5 exact_text",
    "subtotal: 70 exact_text",
    "receipt: 10 exact_text",
  ]);
});
