import { toBill, type Bill, type Line } from "../bill";
import { toBreakdown } from "../breakdown";
import { toMoney, toQuantity } from "../device-reading/figures";
import type { ReadPage, TotalName } from "../schema";
import type { Items } from "../items";
import { pageOf, type BillRecord, type PageRecord } from "../reading";
import type { CheckBill, CheckLine, Less } from "./types";

// The bill as the checks see it. Nothing here chooses a figure.

/** "5%" or "10.00". */
function lessOf(text: string | null | undefined): Less | null {
  // Nothing, a dash or zero takes nothing off.
  if (!text || /^([\s0.,%()₹*/\-–—]|rs\.?|inr|nil)*$/i.test(text)) return null;
  const percent = /^(\d{1,2}(?:\.\d{1,2})?)\s*%$/.exec(text.trim())?.[1];
  if (percent) return { basisPoints: Math.round(Number(percent) * 100) };
  const money = toMoney(text);
  if (money === null) return "unread";
  const paise = Math.abs(money);
  // Under "GST %" or "Disc %" the sign is in the heading, so a small bare figure can be either.
  return /^\d{1,2}(\.\d{1,2})?$/.test(text.trim()) && paise <= 3000
    ? { paise, basisPoints: paise }
    : { paise };
}

/**
 * Q1: decided by the founder. Points are shown only for a bill that was read from PDF text alone, because totals and sections run
 * over pages, and a misread photo page could turn a correct PDF page into a point.
 */
export const canCheck = (pages: PageRecord[]) =>
  pages.length > 0 &&
  pages.every(({ handledAs, forChecks }) => handledAs === "pdf" && forChecks);

/**
 * The pages of a PDF whose text was there but could not be read for a check, if nothing but these keeps the bill from
 * one. Empty if a page is a photo or a scan.
 */
export function pdfPagesNotRead(pages: PageRecord[]): number[] {
  const numbers: number[] = [];
  for (const [i, { handledAs, results }] of pages.entries()) {
    if (handledAs === "pdf") continue;
    // Only a page with real text of its own has a reason. A scan has none, and a photo has no such result.
    if (!results.P1?.why) return [];
    numbers.push(i + 1);
  }
  return numbers;
}

/** The rows that can be this line. A row number that nobody read is filled in on the line, so it can be empty here. */
const rowsOfLine = (line: Line, read: ReadPage | null) => {
  // A line that the family set right is found by what was read.
  const was = line.corrected ?? line;
  return (
    read?.rows.filter(
      ({ serial, text, amount }) =>
        (serial === null || serial === line.serial) &&
        text === was.text &&
        toMoney(amount) === was.amountPaise,
    ) ?? []
  );
};

/** A quantity or rate that is printed on the row of this line, and is no number. */
function unreadOnRow(line: Line, read: ReadPage | null): ("qty" | "rate")[] {
  const rows = rowsOfLine(line, read);
  // A figure that the family typed is no longer unread.
  const typed = (value: number | null) => !!line.corrected && value !== null;
  return [
    ...(!typed(line.qtyMilli) && rows.some(({ qty }) => qty && !toQuantity(qty))
      ? (["qty"] as const)
      : []),
    ...(!typed(line.ratePaise) &&
    rows.some(({ rate }) => rate && toMoney(rate) === null)
      ? (["rate"] as const)
      : []),
  ];
}

/** "12 half days" is no quantity that can be counted, but it says what it is counted in. */
const timeUnit = (line: Line, read: ReadPage | null) =>
  rowsOfLine(line, read)
    .flatMap(
      ({ qty }) =>
        /(half[\s-]*days?|hours?|hrs?)\b/i.exec(qty ?? "")?.[0] ?? [],
    )
    .at(0) ?? null;

function checkLine(
  line: Line,
  at: number,
  items: Items,
  read: ReadPage | null,
): CheckLine {
  const item = line.itemId ? items.find(line.text) : null;
  const { printed } = line;
  const mrpPaise = toMoney(printed?.mrp ?? null);
  return {
    id: `${line.page}.${at}`,
    page: line.page,
    serial: line.serial,
    at,
    section: line.section,
    category: line.category,
    itemId: line.itemId,
    perDay: item?.perDay ?? false,
    drug: item?.drug
      ? [item.drug.generic, item.drug.strength, item.drug.form].join("|")
      : null,
    text: line.text,
    from: printed?.from ?? null,
    to: printed?.to ?? null,
    unit: line.unit ?? timeUnit(line, read),
    qtyMilli: line.qtyMilli,
    ratePaise: line.ratePaise,
    mrpPaise,
    amountPaise: line.amountPaise,
    discount: lessOf(printed?.discount),
    tax: lessOf(printed?.tax),
    unreadFigures: [
      ...unreadOnRow(line, read),
      ...(printed?.mrp && mrpPaise === null ? (["mrp"] as const) : []),
    ],
    corrected: !!line.corrected,
  };
}

/** A printed page number that is out of step shows that a page is missing, whatever else looks whole. */
const skipsPages = (records: PageRecord[]) =>
  records
    .map(pageOf)
    .some(
      (page, i) =>
        (page?.printedPage && page.printedPage !== i + 1) ||
        (page?.printedPages && page.printedPages !== records.length),
    );

/**
 * Whether every page of the bill is proven to be here: printed page numbers with none missing, row numbers unbroken
 * from 1, or one whole PDF file that holds the final total.
 */
function isProven(
  records: PageRecord[],
  lines: CheckLine[],
  hasTotal: boolean,
) {
  const printed = records.map((page) => pageOf(page));
  if (skipsPages(records)) return false;
  const of = printed[0]?.printedPages;
  const numbers = new Set(printed.map((page) => page?.printedPage));
  if (
    of === records.length &&
    numbers.size === of &&
    printed.every(
      (page) =>
        page?.printedPages === of &&
        !!page.printedPage &&
        page.printedPage <= of,
    )
  )
    return true;
  if (!hasTotal) return false;
  if (lines.length > 0 && lines.every(({ serial }, i) => serial === i + 1))
    return true;
  const file = records[0]?.file;
  return records.every((page, i) => page.file === file && page.at === i + 1);
}

/** Rows that are known to be there: nobody could read them, or their numbers are skipped. */
function unreadRows(bill: Bill, lines: CheckLine[]) {
  // The row can belong to the section above it, or be the first under the next heading.
  const rows = bill.pages.flatMap(({ number, unread }) =>
    unread.flatMap(({ after }) => {
      const isBefore = ({ page, at }: CheckLine) =>
        page < number || (page === number && at <= after);
      const above = lines.filter(isBefore).at(-1)?.section ?? null;
      const below = lines.find((line) => !isBefore(line))?.section ?? null;
      return [...new Set(below ? [above, below] : [above])].map((section) => ({
        page: number,
        section,
      }));
    }),
  );
  type Numbered = { serial: number; section: string | null };
  let last = null as Numbered | null;
  for (const { serial, page, section } of lines) {
    if (serial === null) continue;
    // A section can count from 1 again. The missing row can belong to either side of a jump.
    if (serial !== 1 && serial !== (last?.serial ?? 0) + 1) {
      if (last && last.section !== section)
        rows.push({ page, section: last.section });
      rows.push({ page, section });
    }
    last = { serial, section };
  }
  return rows;
}

/**
 * The subtotals, each under the section of its lines: a heading is in capitals where the summary is not. A bill often
 * lists them again in a summary, and the same figure again is the same subtotal.
 */
function subtotalsOf(
  pages: { number: number; page: ReadPage | null }[],
  lines: CheckLine[],
) {
  const sections = new Map(
    lines.flatMap(({ section }) =>
      section ? [[section.toLowerCase(), section]] : [],
    ),
  );
  const found = new Map<string, CheckBill["subtotals"][number]>();
  for (const { number, page } of pages)
    for (const { section, amount } of page?.subtotals ?? []) {
      const paise = toMoney(amount);
      if (paise === null) continue;
      const name = section
        ? (sections.get(section.toLowerCase()) ?? section)
        : null;
      const key = `${name?.toLowerCase()} ${paise}`;
      const holdsRows = (on: number) =>
        lines.some((line) => line.page === on && line.section === name);
      const first = found.get(key);
      // A summary can stand before the rows: the page to name is the one that has them.
      if (!first || (!holdsRows(first.page) && holdsRows(number)))
        found.set(key, { section: name, paise, page: number });
    }
  return [...found.values()];
}

/**
 * Whether two pages have the same rows: a page that is here twice would be counted twice. The rows are compared as they
 * were read, so that setting one copy right does not hide the other.
 */
function repeats({ pages }: Bill) {
  const all = pages
    .filter(({ lines }) => lines.length > 0)
    .map(({ lines }) =>
      JSON.stringify(
        lines.map((line) => {
          const { text, qtyMilli, amountPaise } = line.corrected ?? line;
          return [line.serial, text, line.printed?.from, qtyMilli, amountPaise];
        }),
      ),
    );
  return new Set(all).size < all.length;
}

/** Null if the bill cannot be checked. */
export function toCheckBill(
  record: BillRecord,
  records: PageRecord[],
  items: Items,
): CheckBill | null {
  if (!canCheck(records)) return null;
  const bill = toBill(record, records, items);
  const lines = bill.pages.flatMap((page) =>
    page.lines.map((line, i) =>
      checkLine(line, i + 1, items, pageOf(records[page.number - 1]!)),
    ),
  );
  const pages = records.map((page, i) => ({
    number: i + 1,
    page: pageOf(page),
    byAi: !!page.ai,
  }));
  const printed = pages.flatMap(({ page }) => page?.discountPercent ?? []);
  // Such as "10% on room": it names a part of the bill.
  const percents = new Set(
    printed.map(
      (text) => /^\s*(\d+(?:\.\d+)?)\s*%?\s*$/.exec(text)?.[1] ?? null,
    ),
  );
  const [percent] = percents;
  const gapPages = bill.pages
    .filter(({ status }) => status !== "read")
    .map(({ number }) => number);
  const totals = Object.fromEntries(
    Object.entries(bill.totals).map(([name, { value }]) => [name, value]),
  );
  const totalPages: CheckBill["totalPages"] = {};
  for (const { number, page } of pages)
    for (const [name, text] of Object.entries(page?.totals ?? {}))
      if (toMoney(text) === totals[name])
        totalPages[name as TotalName] = number;
  const severalDiscounts = pages.some(
    ({ page }) =>
      page?.partDiscount ||
      page?.parts?.some(({ name }) => name === "discount"),
  );
  const header = pages.flatMap(({ page }) => page?.header ?? []);
  return {
    lines,
    subtotals: subtotalsOf(pages, lines),
    totals,
    totalPages,
    discountBasisPoints:
      percents.size === 1 && percent ? Math.round(Number(percent) * 100) : null,
    partDiscount:
      percents.size > 1 ||
      (percents.size === 1 && !percent) ||
      severalDiscounts,
    discountInLines:
      toBreakdown(bill).discountInLines ||
      lines.some(({ discount }) => discount !== null),
    receipts: pages.flatMap(({ page }) =>
      (page?.receipts ?? []).flatMap(({ ref, date, amount }) => {
        const paise = toMoney(amount);
        return paise === null ? [] : [{ ref, date, paise }];
      }),
    ),
    // AI does not say that it left a payment out, so nobody knows for a page that it read.
    otherPayments: pages.some(({ page, byAi }) => byAi || page?.otherPayments),
    // AI pages and lines that do not say what was paid give no sum.
    paymentsPaise: pages.every(
      ({ page, byAi }) => !byAi && (!page?.otherPayments || page.payments),
    )
      ? pages
          .flatMap(({ page }) => page?.payments ?? [])
          .map((text) => Math.abs(toMoney(text) ?? 0))
      : [],
    advanceUnclear:
      pages.some(({ page }) => page?.advanceUnclear) ||
      new Set(
        pages.flatMap(
          ({ page }) => toMoney(page?.totals.credited ?? null) ?? [],
        ),
      ).size > 1,
    taxUnclear: pages.some(({ page }) => page?.taxUnclear),
    admitted: bill.admitted?.value ?? null,
    discharged: bill.discharged?.value ?? null,
    billDate: header.flatMap(({ billDate }) => billDate ?? [])[0] ?? null,
    billType: header.some(({ billType }) => billType === "final")
      ? "final"
      : (header.flatMap(({ billType }) => billType ?? [])[0] ?? null),
    datesCorrected:
      record.corrected?.admitted !== undefined ||
      record.corrected?.discharged !== undefined,
    pageNumbersSkip: skipsPages(records),
    gapPages,
    unreadRows: unreadRows(bill, lines),
    repeatedPages: repeats(bill),
    pagesProven:
      !gapPages.length &&
      isProven(
        records,
        lines,
        totals.gross !== undefined || totals.net !== undefined,
      ),
  };
}
