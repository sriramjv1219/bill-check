import { toBill, type Bill, type Line } from "../bill";
import { toBreakdown } from "../breakdown";
import { toMoney } from "../device-reading/figures";
import type { Items } from "../items";
import { pageOf, type BillRecord, type PageRecord } from "../reading";
import type { CheckBill, CheckLine, Less } from "./types";

// The bill as the checks see it. Nothing here chooses a figure.

/** "5%" or "10.00". */
function lessOf(text: string | null | undefined): Less | null {
  if (!text?.trim()) return null;
  const percent = /^(\d{1,2}(?:\.\d{1,2})?)\s*%$/.exec(text.trim())?.[1];
  if (percent) return { basisPoints: Math.round(Number(percent) * 100) };
  const paise = toMoney(text);
  return paise === null ? "unread" : { paise: Math.abs(paise) };
}

/**
 * Q1: assumed. Points are shown only for a bill that was read from PDF text alone, because totals and sections run
 * over pages, and a misread photo page could turn a correct PDF page into a point.
 */
export const canCheck = (pages: PageRecord[]) =>
  pages.length > 0 && pages.every(({ handledAs }) => handledAs === "pdf");

function checkLine(line: Line, at: number, items: Items): CheckLine {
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
    unit: line.unit,
    qtyMilli: line.qtyMilli,
    ratePaise: line.ratePaise,
    mrpPaise,
    amountPaise: line.amountPaise,
    discount: lessOf(printed?.discount),
    tax: lessOf(printed?.tax),
    unreadFigures: printed?.mrp && mrpPaise === null ? ["mrp"] : [],
    corrected: false,
  };
}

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
  const rows = bill.pages.flatMap(({ number, unread }) =>
    unread.map(({ after }) => {
      const before = lines.filter(
        ({ page, at }) => page < number || (page === number && at <= after),
      );
      return { page: number, section: before.at(-1)?.section ?? null };
    }),
  );
  let last: number | null = null;
  for (const { serial, page, section } of lines) {
    if (serial === null) continue;
    // A section can count from 1 again.
    if (last !== null && serial !== 1 && serial !== last + 1)
      rows.push({ page, section });
    last = serial;
  }
  return rows;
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
    page.lines.map((line, i) => checkLine(line, i + 1, items)),
  );
  const pages = records.map((page, i) => ({
    number: i + 1,
    page: pageOf(page),
    byAi: !!page.ai,
  }));
  const percents = new Set(
    pages.flatMap(({ page }) => page?.discountPercent ?? []),
  );
  const [percent] = percents;
  const gapPages = bill.pages
    .filter(({ status }) => status !== "read")
    .map(({ number }) => number);
  const totals = Object.fromEntries(
    Object.entries(bill.totals).map(([name, { value }]) => [name, value]),
  );
  const severalDiscounts =
    pages.flatMap(
      ({ page }) =>
        page?.parts?.filter(({ name }) => name === "discount") ?? [],
    ).length > 0;
  const header = pages.flatMap(({ page }) => page?.header ?? []);
  return {
    lines,
    subtotals: pages.flatMap(({ number, page }) =>
      (page?.subtotals ?? []).flatMap(({ section, amount }) => {
        const paise = toMoney(amount);
        return paise === null
          ? []
          : [{ section: section || null, paise, page: number }];
      }),
    ),
    totals,
    discountBasisPoints:
      percents.size === 1
        ? Math.round(Number(percent!.replace("%", "")) * 100)
        : null,
    partDiscount: percents.size > 1 || severalDiscounts,
    discountInLines:
      toBreakdown(bill).discountInLines ||
      lines.some(({ discount }) => discount !== null),
    receipts: pages.flatMap(({ page }) =>
      (page?.receipts ?? []).flatMap(({ ref, amount }) => {
        const paise = toMoney(amount);
        return paise === null ? [] : [{ ref, paise }];
      }),
    ),
    // AI does not say that it left a payment out, so nobody knows for a page that it read.
    otherPayments: pages.some(({ page, byAi }) => byAi || page?.otherPayments),
    admitted: bill.admitted?.value ?? null,
    discharged: bill.discharged?.value ?? null,
    billDate: header.flatMap(({ billDate }) => billDate ?? [])[0] ?? null,
    billType: header.flatMap(({ billType }) => billType ?? [])[0] ?? null,
    datesCorrected:
      record.corrected?.admitted !== undefined ||
      record.corrected?.discharged !== undefined,
    gapPages,
    unreadRows: unreadRows(bill, lines),
    pagesProven:
      !gapPages.length &&
      isProven(
        records,
        lines,
        totals.gross !== undefined || totals.net !== undefined,
      ),
  };
}
