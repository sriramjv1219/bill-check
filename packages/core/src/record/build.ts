import { toBill, type Line } from "../bill";
import type { Items } from "../items";
import { markOf } from "../papers/points";
import { rulesFile } from "../checks/rules";
import { judge, type Judged } from "../photo/judge";
import { pageFor } from "../photo/stay";
import { isTrusted } from "../photo/votes";
import type { SeenPage, SeenRow } from "../photo/types";
import {
  asCounted,
  pageOf,
  statusOf,
  type BillRecord,
  type PageRecord,
} from "../reading";
import { cityOf, namesAPerson, tidyHospital } from "./place";
import { readerVersion, type ReadersUsed } from "./reader-version";
import {
  consentVersion,
  mostFindings,
  mostLines,
  nextStepOf,
  type Plan,
  type Rating,
  type SavedLine,
  type SavedRecord,
  type Source,
} from "./types";

// Builds the record from a list of allowed fields, and never by removing fields. Each field is set here by name, so
// that nothing new on a bill can find its way in.

/** What the family answered before they agreed to keep a copy. */
export type Feedback = {
  ratings?: Record<string, Rating>;
  usefulness?: number;
  recommend?: number;
  plan?: Plan;
};

export type RecordFrom = {
  bill: BillRecord;
  pages: PageRecord[];
  items: Items;
  feedback: Feedback;
  /** The SHA-256 of the deletion code, in hex. */
  codeHash: string;
  /** Which files of the bill are PDFs, by their place. */
  pdfFiles: number[];
};

/** The most that the database takes for a quantity. */
const mostQuantity = 2_147_483_647;

const count = (value: number | null | undefined, most: number) =>
  Number.isInteger(value) && value! >= 0 && value! <= most ? value! : null;

const money = (value: number | null) =>
  Number.isSafeInteger(value) ? value : null;

/** On a photo, the date of the bill counts only if two readings bear it out. */
function clearBillDate({ seen, checkBill }: Judged) {
  if (!seen) return checkBill.billDate;
  const figure = pageFor(seen, (page) => page.billDate)?.billDate;
  return isTrusted(figure) ? figure!.value : null;
}

/** The first day of the month of a date, so that the exact date is never kept. */
const monthOf = (date: string | null) =>
  date && /^(19|20)\d{2}-\d{2}-\d{2}$/.test(date)
    ? `${date.slice(0, 7)}-01`
    : null;

/** On a photo, a quantity or rate that two readings do not bear out is saved empty. */
function clearFigure(
  row: SeenRow | undefined,
  name: "qty" | "rate",
  value: number | null,
) {
  const trust = row?.figures[name]?.trust;
  return trust === "disputed" || trust === "read_once" ? null : money(value);
}

function sourceOfBill(pages: PageRecord[]): Source {
  if (pages.every(({ handledAs }) => handledAs === "pdf")) return "pdf";
  return pages.every(({ handledAs }) => handledAs === "photo")
    ? "photo"
    : "mixed";
}

function cityOfBill(pages: PageRecord[]) {
  const found = new Set(
    pages.flatMap((page) => {
      const read = pageOf(page) ?? page.ai;
      return cityOf(read?.header?.city ?? null) ?? [];
    }),
  );
  return found.size === 1 ? [...found][0]! : null;
}

function readersUsed({ bill, pages, pdfFiles }: RecordFrom): ReadersUsed {
  return {
    pdf: pages.some(({ file }) => pdfFiles.includes(file)),
    paddle: pages.some(({ paddle }) => !!paddle),
    tesseract: pages.some(({ tesseract }) => !!tesseract),
    firstAi: bill.aiTags?.first ?? null,
    secondAi: bill.aiTags?.second ?? null,
  };
}

/** Null if the bill cannot be checked, or if it is larger than anything a store takes. */
export function toRecord(from: RecordFrom): SavedRecord | null {
  const { bill: record, pages, items, feedback, codeHash } = from;
  const judged = judge(record, pages, items);
  if (!judged || !pages.length) return null;
  const counted = asCounted(record, pages);
  const bill = toBill(record, counted, items);

  /** The number of each line in the record, by its page and its place on the page. */
  const numbers = new Map<string, number>();
  /** Rows that give a number of a person, which is no money. Neither they nor a point about them is saved. */
  const leftOut = new Set<string>();
  const lines: SavedLine[] = [];
  let number = 0;
  for (const page of bill.pages) {
    const seen: SeenPage | undefined = judged.seen?.[page.number - 1];
    for (const [i, line] of page.lines.entries()) {
      number++;
      if (namesAPerson(line.text)) {
        leftOut.add(`${page.number}.${i + 1}`);
        continue;
      }
      numbers.set(`${page.number}.${i + 1}`, number);
      const saved = toLine(
        line,
        number,
        seen?.photo ? seen.rows[i] : undefined,
      );
      if (saved) lines.push(saved);
    }
  }

  const shown = judged.findings.filter(
    ({ places }) =>
      !places.some(({ page, at }) => leftOut.has(`${page}.${at}`)),
  );
  const findings = shown.map((finding, i) => ({
    finding_no: i + 1,
    check_id: finding.checkId,
    class: finding.class,
    line_nos: finding.places.flatMap(
      ({ page, at }) => numbers.get(`${page}.${at}`) ?? [],
    ),
    will_ask: willAsk(markOf(record.marks ?? {}, finding)),
    at_stake_paise: money(finding.atStakePaise),
    rating: markOf(feedback.ratings ?? {}, finding) ?? null,
  }));
  if (lines.length > mostLines || findings.length > mostFindings) return null;

  const { hospital, admitted, discharged } = bill;
  const isStayClear = !!admitted?.clear && !!discharged?.clear;
  return {
    code_hash: codeHash,
    consent_version: consentVersion,
    rules_version: String(rulesFile.version),
    reader_version: readerVersion(readersUsed(from)),
    source: sourceOfBill(pages),
    // F7 Q2: assumed. A name that the family typed is never kept, and neither is what it replaced.
    hospital:
      record.corrected?.hospital === undefined && hospital?.clear
        ? tidyHospital(hospital.value)
        : null,
    city: cityOfBill(counted),
    // F7 Q6: assumed. Only a date that is clear, and only its month.
    bill_month: monthOf(
      clearBillDate(judged) ?? (discharged?.clear ? discharged.value : null),
    ),
    nights: isStayClear ? count(bill.nights, 3650) : null,
    pages: pages.length,
    pages_unread: pages.filter(
      (page, i) => statusOf(record, page, i + 1) !== "read",
    ).length,
    gross_paise: money(bill.total?.value ?? null),
    usefulness: count(feedback.usefulness, 5) || null,
    nps: count(feedback.recommend, 10),
    next_step: feedback.plan ? nextStepOf[feedback.plan] : null,
    lines,
    findings,
  };
}

const willAsk = (mark: string | undefined) =>
  mark === "ask" ? true : mark === "not_pursuing" ? false : null;

function toLine(
  line: Line,
  number: number,
  row: SeenRow | undefined,
): SavedLine | null {
  // A line with no amount is not saved, and is never saved as 0. The others keep their numbers.
  const amount = money(line.amountPaise);
  if (amount === null) return null;
  return {
    line_no: number,
    category: line.category,
    item_id: line.itemId,
    qty_milli: count(clearFigure(row, "qty", line.qtyMilli), mostQuantity),
    rate_paise: clearFigure(row, "rate", line.ratePaise),
    amount_paise: amount,
    corrected: !!line.corrected,
  };
}
