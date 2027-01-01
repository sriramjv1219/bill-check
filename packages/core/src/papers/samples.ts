// Made-up results, one for each case that the papers have to get right (F6 stage 2). Only for tests.

import type { Bill, Line } from "../bill";
import { runChecks } from "../checks/run";
import { emptyBill, line as checkLine } from "../checks/test-bill";
import type { CheckBill, CheckLine } from "../checks/types";
import type { PaperInput } from "./types";

type Header = Pick<
  PaperInput,
  "hospital" | "admitted" | "discharged" | "nights" | "unread" | "kept"
>;

const clear = <T>(value: T | null) =>
  value === null ? null : { value, clear: true };

const billLine = (one: CheckLine): Line => ({
  page: one.page,
  serial: one.serial,
  section: one.section,
  category: one.category,
  itemId: one.itemId,
  text: one.text,
  qtyMilli: one.qtyMilli,
  unit: one.unit,
  ratePaise: one.ratePaise,
  amountPaise: one.amountPaise,
  notClear: [],
  place: one.at,
});

/** The bill that says the same as the rest of a sample. */
function billOf(
  lines: CheckLine[],
  total: number | null,
  header: Header,
): Bill {
  const { unread, kept } = header;
  const count = Math.max(1, ...unread.map(({ page }) => page), ...kept);
  return {
    hospital: clear(header.hospital),
    admitted: clear(header.admitted),
    discharged: clear(header.discharged),
    emptied: [],
    nights: header.nights,
    pages: Array.from({ length: count }, (_, i) => {
      const why = unread.find(({ page }) => page === i + 1)?.why;
      return {
        number: i + 1,
        status: why ?? "read",
        hasTotals: i === 0 && total !== null,
        unread: [],
        lines: i === 0 ? lines.map(billLine) : [],
      };
    }),
    total: clear(total),
    totals: total === null ? {} : { gross: { value: total, clear: true } },
  };
}

const sumOf = (lines: CheckLine[]) =>
  lines.reduce((sum, { amountPaise }) => sum + (amountPaise ?? 0), 0);

/** Lines of which the first "wrong" ones are charged ₹50.00 too much. */
const linesWith = (wrong: number, name = (i: number) => `Item ${i}`) =>
  Array.from({ length: Math.max(wrong, 2) }, (_, i) =>
    checkLine({
      at: i + 1,
      text: name(i + 1),
      qtyMilli: 2000,
      ratePaise: 500 + i * 100,
      amountPaise: (500 + i * 100) * 2 + (i < wrong ? 5000 : 0),
    }),
  );

function sample(
  lines: CheckLine[],
  {
    total = sumOf(lines),
    checkBill = {},
    ...changes
  }: Partial<PaperInput> & {
    total?: number | null;
    checkBill?: Partial<CheckBill>;
  } = {},
): PaperInput {
  const header: Header = {
    hospital: "Green Valley Hospital",
    admitted: "2026-03-01",
    discharged: "2026-03-06",
    nights: 5,
    unread: [],
    kept: [],
    ...changes,
  };
  const checked = emptyBill({
    lines,
    admitted: header.admitted,
    discharged: header.discharged,
    ...(total !== null && {
      totals: { gross: total },
      totalPages: { gross: 1 },
    }),
    ...checkBill,
  });
  const { findings, notRun } = runChecks(checked);
  return {
    ...header,
    moment: "discharge",
    result: {
      bill: billOf(lines, total, header),
      checkBill: checked,
      findings,
      notRun,
      unconfirmed: [],
    },
    marks: {},
    readBy: "phone",
    looks: null,
    itemsVersion: 1,
    ...changes,
  };
}

const marked = (
  input: PaperInput,
  mark: "ask" | "not_pursuing",
): PaperInput => ({
  ...input,
  marks: Object.fromEntries(
    input.result!.findings.map(({ key }) => [key, mark]),
  ),
});

const long =
  "Disposable sterile surgical gloves powder free size seven and a half, pair, opened in the operation theatre for the procedure";

const one = sample(linesWith(1));
const many = sample(linesWith(8));
const nothing: PaperInput = {
  hospital: null,
  admitted: null,
  discharged: null,
  nights: null,
  moment: "paid",
  result: null,
  marks: {},
  unread: [{ page: 1, why: "failed" }],
  kept: [],
  readBy: "phone",
  looks: null,
  itemsVersion: 1,
};

export const samples = {
  noFindings: sample(linesWith(0)),
  oneFinding: marked(one, "ask"),
  manyFindings: many,
  allAsked: marked(many, "ask"),
  allNotPursuing: marked(many, "not_pursuing"),
  unconfirmed: sample(linesWith(1), {
    result: {
      ...one.result!,
      unconfirmed: [
        { checkId: "CON-04", what: "mrp", page: 1, row: { serial: 2, at: 2 } },
      ],
    },
  }),
  notRead: sample(linesWith(1), {
    unread: [
      { page: 2, why: "failed" },
      { page: 3, why: "partly" },
      { page: 4, why: "not_sent" },
      { page: 5, why: "stopped" },
      { page: 6, why: "skipped" },
    ],
    kept: [7],
    checkBill: { gapPages: [2, 3, 4, 5, 6], pagesProven: false },
  }),
  totalPageNotRead: sample(linesWith(0), {
    total: null,
    unread: [{ page: 2, why: "failed" }],
    checkBill: { gapPages: [2], pagesProven: false },
  }),
  /** Only the total of each section: nothing to check line by line, and so no point. */
  summaryBill: sample(
    ["Room charges", "Pharmacy", "Laboratory"].map((text, i) =>
      checkLine({
        at: i + 1,
        section: text,
        text,
        qtyMilli: null,
        ratePaise: null,
        amountPaise: (i + 1) * 1000000,
      }),
    ),
  ),
  missingPage: sample(linesWith(1), {
    checkBill: { pageNumbersSkip: true, pagesProven: false },
  }),
  nothingRead: nothing,
  longNames: marked(
    sample(
      linesWith(8, (i) => `${i} ${long} ${long}`),
      {
        hospital: `The ${long} Memorial Multispeciality Hospital and Research Institute`,
      },
    ),
    "ask",
  ),
  noHospital: marked(sample(linesWith(1), { hospital: null }), "ask"),
} satisfies Record<string, PaperInput>;
