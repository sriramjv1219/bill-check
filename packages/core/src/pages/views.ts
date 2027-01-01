import { toBill, type Line } from "../bill";
import { toMoney } from "../device-reading/figures";
import type { Items } from "../items";
import {
  nextFor,
  pageOf,
  photoOf,
  stateOf,
  type BillRecord,
  type PageRecord,
} from "../reading";
import type { SeenPage } from "../photo/types";
import { seeBill } from "../photo/whole-bill";
import type { ReadPage, TotalName } from "../schema";
import type { PageView } from "./types";

// What the page rules are given of each page. A number is here only if it is sure: copied from PDF text, or the same in
// two readings.

/** The value that two readings agree on. */
function agreed<T>(values: (T | null | undefined)[]): T | null {
  const seen = values.filter((value) => value !== null && value !== undefined);
  return seen.find((value, i) => seen.indexOf(value) !== i) ?? null;
}

/** The readings of the top of a page: of the phone's two readers, and of AI if it read the whole page. */
const readingsOf = ({ photo, ai }: PageRecord) => [
  ...(photo?.headers.map(({ page }) => page) ?? []),
  ...(ai ? [ai] : []),
];

/** The text of a PDF was copied, not read: one reading is enough. */
const textOfPdf = (record: PageRecord) =>
  record.handledAs === "pdf" ? (record.pdf?.page ?? null) : null;

const plainNumber = (value: string | null | undefined) =>
  value ? value.toUpperCase().replace(/\s/g, "") : null;

type Top = Pick<ReadPage, "billNumber" | "printedPage" | "printedPages">;

function numbersOf(record: PageRecord) {
  const text = textOfPdf(record);
  const readings: Top[] = readingsOf(record);
  const page =
    text?.printedPage ?? agreed(readings.map((one) => one.printedPage));
  return {
    printed: page
      ? {
          page,
          of:
            text?.printedPages ??
            agreed(readings.map((one) => one.printedPages)),
        }
      : null,
    sawNumber: [text, ...readings].some((one) => !!one?.printedPage),
    billNumber:
      plainNumber(text?.billNumber) ??
      agreed(readings.map((one) => plainNumber(one.billNumber))),
  };
}

/** The full amounts that are printed on this page. A photo's counts if both readers saw it, or AI did. */
function totalsOf(record: PageRecord): PageView["totals"] {
  const totals: PageView["totals"] = {};
  const read = pageOf(record);
  for (const [name, text] of Object.entries(read?.totals ?? {})) {
    const paise = toMoney(text);
    if (paise !== null) totals[name as TotalName] = paise;
  }
  if (read) return totals;
  for (const { name, clear, votes } of photoOf(record)?.totals ?? []) {
    const value = votes.find((vote) => vote.value !== null)?.value;
    if (clear && name !== "subtotal" && name !== "receipt" && value)
      totals[name] = value;
  }
  return totals;
}

function subtotalsOf(record: PageRecord): PageView["subtotals"] {
  const read = pageOf(record);
  if (read)
    return read.subtotals.flatMap(({ section, amount }) => {
      const paise = toMoney(amount);
      return paise === null ? [] : [{ section, paise }];
    });
  return (photoOf(record)?.totals ?? []).flatMap(({ name, of, votes }) => {
    const paise = votes.find((vote) => vote.value !== null)?.value;
    return name === "subtotal" && paise ? [{ section: of, paise }] : [];
  });
}

/** The sure row number of each line, or null. */
function serialsOf(
  record: PageRecord,
  lines: Line[],
  seen: SeenPage | null,
): (number | null)[] {
  if (seen?.photo)
    return lines.map((line, i) =>
      seen.rows[i]?.serialTwice ? line.serial : null,
    );
  return lines.map(({ serial }) => serial);
}

function viewOf(
  bill: BillRecord,
  record: PageRecord,
  number: number,
  lines: Line[],
  status: PageView["read"],
  seen: SeenPage | null,
): PageView {
  const read = pageOf(record) ?? textOfPdf(record);
  const readings = readingsOf(record);
  const headers = [
    ...(read?.header ? [read.header] : []),
    ...readings.flatMap(({ header }) => header ?? []),
  ];
  const first = (field: "hospital" | "admitted" | "billDate") =>
    headers.map((header) => header[field]).find(Boolean) ?? null;
  const serials = serialsOf(record, lines, seen);
  const photoRows = photoOf(record)?.rows ?? [];
  const carried =
    // AI marks no row: a first row under no section can go on from the page before.
    read &&
    record.handledAs === "pdf" &&
    !record.results.O3?.ok &&
    !record.results.P2?.ok
      ? !!read.rows[0]?.carried
      : read
        ? read.rows[0]?.section === null
        : !!photoRows[0]?.carried;
  return {
    file: record.file,
    at: record.at,
    number,
    read: status,
    isPhoto: record.handledAs === "photo",
    lines,
    subtotals: subtotalsOf(record),
    ...numbersOf(record),
    totals: totalsOf(record),
    hasStayDates: headers.some(
      ({ admitted, discharged }) => admitted || discharged,
    ),
    header: {
      hospital: first("hospital"),
      admitted: first("admitted"),
      billDate: first("billDate"),
    },
    hasQtyOrRate:
      lines.some(
        ({ qtyMilli, ratePaise }) => qtyMilli !== null || ratePaise !== null,
      ) ||
      !!read?.rows.some(({ qty, rate }) => qty || rate) ||
      photoRows.some(({ numbers }) => numbers.qty || numbers.rate),
    firstSerial: serials[0] ?? null,
    lastSerial: serials.at(-1) ?? null,
    serialsGoUp: serials.every(
      (serial, i) =>
        serial !== null && (i === 0 || serial > (serials[i - 1] ?? Infinity)),
    ),
    carriesOn: carried,
    // F4 S61.1: only where the app would ask to keep it, and no row was read on it, also not one that AI set aside.
    noMoney:
      !lines.length &&
      !record.photo?.rows.length &&
      !record.pdf?.page.rows.length &&
      stateOf(bill, record, number).noMoney &&
      (record.keptAnyway || nextFor(bill, record, number).do === "ask_keep"),
    kept: record.keptAnyway,
  };
}

/** The pages in the order in which they are given. */
export function pageViews(
  bill: BillRecord,
  records: PageRecord[],
  items: Items,
): PageView[] {
  const seen = seeBill(bill, records, items);
  const { pages } = toBill(bill, records, items, seen);
  return records.map((record, i) => {
    const { lines, status } = pages[i]!;
    return viewOf(
      bill,
      record,
      i + 1,
      lines,
      status === "read",
      seen?.[i]?.photo ? seen[i]! : null,
    );
  });
}
