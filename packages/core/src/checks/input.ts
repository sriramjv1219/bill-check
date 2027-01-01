import { toBill, type Bill, type Line } from "../bill";
import { toBreakdown } from "../breakdown";
import { alike } from "../device-reading/columns";
import {
  isNothing,
  timeUnitOf,
  toMoney,
  toQuantity,
} from "../device-reading/figures";
import { billTypeOf, pageFor } from "../photo/stay";
import { asRead, hasNotes } from "../photo/as-read";
import type { SeenPage } from "../photo/types";
import { seeBill } from "../photo/whole-bill";
import type { ReadPage, ReadRow, TotalName } from "../schema";
import type { Items } from "../items";
import {
  pageOf,
  type BillRecord,
  type PageRecord,
  asCounted,
  isCounted,
} from "../reading";
import { nameOf } from "./shared";
import type { CheckBill, CheckLine, Less } from "./types";

// The bill as the checks see it. Nothing here chooses a figure.

/** "5%" or "10.00". */
function lessOf(text: string | null | undefined): Less | null {
  if (!text || isNothing(text)) return null;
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

/** A page of a PDF whose text was there and could not be read for a check. A scan has no text, so it has no reason. */
const isUnusable = ({ handledAs, results }: PageRecord) =>
  handledAs !== "pdf" && !!results.P1?.why;

/**
 * F5 Q2: answered by the founder on 30 December 2026. A bill with photo pages is checked by the rules for photos, also if some of its pages are PDF text.
 * F5 Q15: answered by the founder on 30 December 2026. A photo page that was begun before F5 lacks what the checks need, and is not checked.
 */
const hasAll = (pages: PageRecord[]) =>
  pages.length > 0 &&
  pages.every(
    (page) =>
      page.forChecks &&
      (page.handledAs === "pdf" || page.forPhotos) &&
      !isUnusable(page),
  );

/**
 * Whether a family is shown points.
 * F5 Q2: answered by the founder on 30 December 2026. Also if some pages are PDF text and others photos.
 */
export const canCheck = hasAll;

/** The numbers of those pages. They keep the whole bill from being checked. */
export const pdfPagesNotRead = (pages: PageRecord[]): number[] =>
  pages.flatMap((page, i) => (isUnusable(page) ? [i + 1] : []));

/** The rows that can be this line. A row number that nobody read is filled in on the line, so it can be empty here. */
const rowsOfLine = (line: Line, read: ReadPage | null, isPhoto: boolean) => {
  // Every row of a photo is a line, in the same order.
  if (isPhoto) return read?.rows.slice(line.place - 1, line.place) ?? [];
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
function unreadOnRow(line: Line, rows: ReadRow[]): ("qty" | "rate")[] {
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

const timeUnit = (rows: ReadRow[]) =>
  rows.flatMap(({ qty }) => timeUnitOf(qty) ?? []).at(0) ?? null;

function checkLine(
  line: Line,
  at: number,
  items: Items,
  rows: ReadRow[],
  isUnplaced: boolean,
): CheckLine {
  const item = line.itemId ? items.byId(line.itemId) : null;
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
    unit: line.unit ?? timeUnit(rows),
    qtyMilli: line.qtyMilli,
    ratePaise: line.ratePaise,
    mrpPaise,
    amountPaise: line.amountPaise,
    discount: lessOf(printed?.discount),
    tax: lessOf(printed?.tax),
    unreadFigures: [
      ...unreadOnRow(line, rows),
      ...(printed?.mrp && mrpPaise === null ? (["mrp"] as const) : []),
    ],
    ...(isUnplaced && { unplaced: true }),
    corrected: !!line.corrected,
    ...(line.readAs && { readAs: line.readAs }),
  };
}

/**
 * F4 Q16: assumed. The printed numbers that the pages of the bill should have, in their order. A page that was kept
 * although it charges nothing, or removed as no bill, has its number all the same. A copy that was removed adds none:
 * its number is on the page that was kept, and if it is not, the two were not one page (S57.3).
 */
function numbersDue(
  { removed = [] }: BillRecord,
  records: PageRecord[],
  printed: (ReadPage | null)[],
): { due: number[]; all: number } {
  const own = new Set(
    records.flatMap(({ keptAnyway }, i) =>
      keptAnyway ? [] : (printed[i]?.printedPage ?? []),
    ),
  );
  const aside = new Set(
    [
      ...removed.flatMap(({ why, printedPage }) =>
        why === "not_bill" && printedPage ? [printedPage] : [],
      ),
      ...records.flatMap(({ keptAnyway }, i) =>
        keptAnyway ? (printed[i]?.printedPage ?? []) : [],
      ),
    ].filter((number) => !own.has(number)),
  );
  const all =
    records.filter(({ keptAnyway }) => !keptAnyway).length + aside.size;
  const due = Array.from({ length: all + aside.size }, (_, i) => i + 1).filter(
    (number) => !aside.has(number),
  );
  return { due, all };
}

/** A printed page number that is out of step shows that a page is missing, whatever else looks whole. */
function skipsPages(
  bill: BillRecord,
  records: PageRecord[],
  printed: (ReadPage | null)[],
) {
  const { due, all } = numbersDue(bill, records, printed);
  return printed
    .filter((_, i) => !records[i]!.keptAnyway)
    .some(
      (page, i) =>
        (page?.printedPage && page.printedPage !== due[i]) ||
        (page?.printedPages && page.printedPages !== all),
    );
}

/** Every page of the one PDF file is in the bill, or was taken out of it by an answer. */
function isOneFile({ removed = [] }: BillRecord, records: PageRecord[]) {
  const file = records[0]?.file;
  if (!records.every((page) => page.file === file)) return false;
  const here = [...records, ...removed.filter((one) => one.file === file)]
    .map(({ at }) => at)
    .sort((a, b) => a - b);
  return here.every((at, i) => at === i + 1);
}

/**
 * Whether every page of the bill is proven to be here: printed page numbers with none missing, row numbers unbroken
 * from 1, or one whole PDF file that holds the final total.
 */
function isProven(
  bill: BillRecord,
  records: PageRecord[],
  printed: (ReadPage | null)[],
  seen: SeenPage[] | null,
  lines: CheckLine[],
  hasTotal: boolean,
) {
  if (skipsPages(bill, records, printed)) return false;
  const { all } = numbersDue(bill, records, printed);
  const own = printed.filter((_, i) => !records[i]!.keptAnyway);
  // They are in step, so each has its own number.
  if (
    own.length > 0 &&
    own.every((page) => page?.printedPages === all && !!page.printedPage)
  )
    return true;
  if (!hasTotal) return false;
  // A number on a photo counts if two readings agree on it. Between two that do, and that are as many rows apart as
  // their numbers, no row can be missing.
  const rows = seen?.flatMap(({ rows }) => rows);
  const isSure = (i: number) => !rows || rows[i]!.serialTwice;
  if (
    lines.length > 0 &&
    isSure(lines.length - 1) &&
    lines.every(({ serial }, i) => serial === i + 1 || !isSure(i))
  )
    return true;
  // Whoever took photos can have left one out.
  return !seen && isOneFile(bill, records);
}

/**
 * F4 S64.4: while an added page is not read, only the pages that were there before can prove the bill. What was proven
 * then stays proven, and the added pages that were read prove nothing by themselves: the unread one can hold rows.
 */
function isProvenWith(
  bill: BillRecord,
  records: PageRecord[],
  counted: boolean[],
  printed: (ReadPage | null)[],
  seen: SeenPage[] | null,
  lines: CheckLine[],
  hasTotal: boolean,
) {
  const isWaiting = counted.includes(false);
  const proof = records.flatMap((page, i) =>
    counted[i] && !(isWaiting && page.added) ? [i] : [],
  );
  const own = proof.map((i) => printed[i] ?? null);
  const photos = seen && proof.map((i) => seen[i]!);
  return isProven(
    bill,
    proof.map((i) => records[i]!),
    own,
    photos?.some(({ photo }) => photo) ? photos : null,
    lines.filter(({ page }) => proof.includes(page - 1)),
    hasTotal &&
      (!isWaiting ||
        own.some(
          (page) =>
            toMoney(page?.totals.gross ?? null) !== null ||
            toMoney(page?.totals.net ?? null) !== null,
        )),
  );
}

/** Rows that are known to be there: nobody could read them, or their numbers are skipped. */
function unreadRows(bill: Bill, lines: CheckLine[], seen: SeenPage[] | null) {
  // The row can belong to the section above it, or be the first under the next heading.
  const rows = bill.pages.flatMap((page) => {
    const { number, unread } = page;
    const ends = [0, page.lines.length];
    return [
      ...unread.map(({ after }) => after),
      ...(seen?.[number - 1]?.isUnfinished ? ends : []),
    ].flatMap((after) => {
      const isBefore = ({ page, at }: CheckLine) =>
        page < number || (page === number && at <= after);
      const above = lines.filter(isBefore).at(-1)?.section ?? null;
      const below = lines.find((line) => !isBefore(line))?.section ?? null;
      return [...new Set(below ? [above, below] : [above])].map((section) => ({
        page: number,
        section,
      }));
    });
  });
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
  // F4 S59.4: the heading that stands where each page begins, in the order of the bill.
  let before: string | null = null;
  for (const { number, page } of pages) {
    for (const { section: named, carried, amount } of page?.subtotals ?? []) {
      const section = carried ? before : named;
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
    before =
      page?.lastHeading ??
      lines.findLast((line) => line.page === number)?.section ??
      before;
  }
  return [...found.values()];
}

/**
 * Whether two pages have the same rows: a page that is here twice would be counted twice. The rows are compared as they
 * were read, so that setting one copy right does not hide the other. Two photos of one page are never read exactly
 * alike, so most of their rows have to be the same.
 * F5 Q21: answered by the founder on 30 December 2026. F4 asks the family about it. Until then nothing is checked, as
 * with two pages that are alike.
 */
function repeats(
  { pages }: Bill,
  records: PageRecord[],
  isPhoto: boolean[],
  answers: BillRecord["answers"] = [],
) {
  const rows = pages.map(({ lines }) =>
    JSON.stringify(
      lines.map((line) => {
        const { text, qtyMilli, amountPaise } = line.corrected ?? line;
        return [line.serial, text, line.printed?.from, qtyMilli, amountPaise];
      }),
    ),
  );
  // F4 S57.2: "They are different pages" is taken at its word.
  const isDifferent = (i: number, j: number) =>
    answers.some(
      (answer) =>
        answer.ask === "same_page" &&
        answer.answer === "different" &&
        [i, j].every((k) =>
          answer.pages.some(
            ({ file, at }) =>
              file === records[k]!.file && at === records[k]!.at,
          ),
        ),
    );
  return pages.some((page, i) =>
    pages.some(
      (other, j) =>
        j > i &&
        page.lines.length > 0 &&
        !isDifferent(i, j) &&
        (rows[i] === rows[j] ||
          ((isPhoto[i] || isPhoto[j]) &&
            arePhotosOfOnePage(page.lines, other.lines))),
    ),
  );
}

/** So much of two pages has to be the same, and so alike have two names to be. */
const mostlySame = 0.8;

/** How two lines of two photos can be one line on paper. "date" and "number" say more than a name and an amount. */
function sameLine(one: Line, other: Line) {
  const [a, b] = [one.corrected ?? one, other.corrected ?? other];
  const [from, otherFrom] = [one, other].map(
    ({ printed }) => printed?.from ?? null,
  );
  const isNumbered = one.serial !== null && one.serial === other.serial;
  const isPriced = a.amountPaise === b.amountPaise && from === otherFrom;
  const isOtherNumber =
    !isNumbered && one.serial !== null && other.serial !== null;
  // Comparing names is slow, so it comes last.
  const isNamed = () => alike(nameOf(a), nameOf(b)) >= mostlySame;
  return {
    is: () => isPriced && !isOtherNumber && isNamed(),
    /** One of the photos can have a figure or the name wrong. */
    canBe: () => !isOtherNumber && (isNumbered || isPriced || isNamed()),
    isSure: isNumbered || (from !== null && from === otherFrom),
  };
}

export function arePhotosOfOnePage(page: Line[], other: Line[]) {
  const left = [...other];
  const alone: Line[] = [];
  let same = 0;
  let sure = 0;
  for (const line of page) {
    const at = left.findIndex((one) => sameLine(line, one).is());
    if (at < 0) {
      alone.push(line);
      continue;
    }
    same++;
    if (sameLine(line, left[at]!).isSure) sure++;
    left.splice(at, 1);
  }
  const most = Math.max(page.length, other.length);
  if (!same) return false;
  if (same >= mostlySame * most) return true;
  // On a short page, one row that is misread is a large part of it. Then the others have to say more.
  const [one] = alone;
  const [two] = left;
  return (
    same >= most - 1 && sure > 0 && (!one || !two || sameLine(one, two).canBe())
  );
}

/** Null if the bill cannot be checked. */
export function toCheckBill(
  record: BillRecord,
  records: PageRecord[],
  items: Items,
  /** The pages after all decisions, if the bill has photos. */
  seen: SeenPage[] | null = seeBill(record, records, items),
): CheckBill | null {
  // F4 S64.3: an added page that is not read yet is left out. It keeps its number.
  const counted = records.map((page, i) => isCounted(record, page, i + 1));
  records = asCounted(record, records);
  const own = records.filter((_, i) => counted[i]);
  if (!hasAll(own)) return null;
  const bill = toBill(record, records, items, seen);
  const pages = records.map((page, i) => {
    const photo = seen?.[i]?.photo ? seen[i] : null;
    return {
      number: i + 1,
      page: photo ? asRead(photo, page, items) : pageOf(page),
      isPhoto: !!photo,
      // The readers of the phone note what was paid. AI does not.
      byAi: !!page.ai && !(photo && hasNotes(page)),
    };
  });
  const lines = bill.pages.flatMap((page) => {
    const { page: read, isPhoto } = pages[page.number - 1]!;
    return page.lines.map((line, i) =>
      checkLine(
        line,
        i + 1,
        items,
        rowsOfLine(line, read, isPhoto),
        isPhoto && !!seen?.[page.number - 1]?.rows[i]?.leftOver,
      ),
    );
  });
  const reads = pages.map(({ page }) => page);
  const printed = pages.flatMap(({ page }) => page?.discountPercent ?? []);
  // Such as "10% on room": it names a part of the bill.
  const percents = new Set(
    printed.map(
      (text) => /^\s*(\d+(?:\.\d+)?)\s*%?\s*$/.exec(text)?.[1] ?? null,
    ),
  );
  const [percent] = percents;
  const gapPages = bill.pages
    .filter(({ status, number }) => counted[number - 1] && status !== "read")
    .map(({ number }) => number);
  const totals = Object.fromEntries(
    Object.entries(bill.totals).map(([name, { value }]) => [name, value]),
  );
  const totalsReadAs = Object.fromEntries(
    Object.entries(bill.totals).flatMap(([name, { readAs }]) =>
      readAs === undefined ? [] : [[name, readAs]],
    ),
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
    ...(Object.keys(totalsReadAs).length && { totalsReadAs }),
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
    billDate: seen
      ? (pageFor(seen, (page) => page.billDate)?.billDate.value ?? null)
      : (header.flatMap(({ billDate }) => billDate ?? [])[0] ?? null),
    billType: seen
      ? billTypeOf(seen)
      : header.some(({ billType }) => billType === "final")
        ? "final"
        : (header.flatMap(({ billType }) => billType ?? [])[0] ?? null),
    datesCorrected:
      record.corrected?.admitted !== undefined ||
      record.corrected?.discharged !== undefined,
    pageNumbersSkip: skipsPages(
      record,
      own,
      reads.filter((_, i) => counted[i]),
    ),
    // F4 S64.5: after a page was added, "Yes" counts as "I am not sure".
    ...(!records.some(({ added }) => added) &&
      record.answers?.some(
        (one) => one.ask === "every_page" && one.answer === "yes",
      ) && { pagesByWord: true }),
    gapPages,
    unreadRows: unreadRows(
      { ...bill, pages: bill.pages.filter((_, i) => counted[i]) },
      lines,
      seen,
    ),
    repeatedPages: repeats(
      bill,
      records,
      pages.map((page) => page.isPhoto),
      record.answers,
    ),
    pagesProven:
      !gapPages.length &&
      isProvenWith(
        record,
        records,
        counted,
        reads,
        seen,
        lines,
        totals.gross !== undefined || totals.net !== undefined,
      ),
  };
}
