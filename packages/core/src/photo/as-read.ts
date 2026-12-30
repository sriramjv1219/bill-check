import { toMoney } from "../device-reading/figures";
import { partsOf, settle } from "../device-reading/settle";
import type { Notes, PhotoReading } from "../device-reading/read-photo";
import type { Items } from "../items";
import type { PageRecord } from "../reading";
import type { ReadPage, ReadRow } from "../schema";
import { nameOfRow } from "./whole-bill";
import type { SeenPage, SeenRow } from "./types";
import { isTrusted } from "./votes";

// Writes a settled photo page in the form that every reader gives, so that the checks need not know where a page comes
// from. How far each figure can be trusted is not in it.

const money = (paise: number) => (paise / 100).toFixed(2);

/** Money, or a percentage as it is printed. */
const text = (value: number | string | null | undefined) =>
  typeof value === "number" ? money(value) : (value ?? null);

/** The column is printed, and no reading has the figure. It is no number that anything can be worked out with. */
const unread = "?";

export function readRowOf(row: SeenRow, items: Items): ReadRow {
  const { figures, section, serial, from, to, unit, top, bottom } = row;
  const { qty, rate, mrp, amount, discount, tax } = figures;
  const orUnread = (
    figure: typeof qty,
    write = text as (value: number | string) => string | null,
  ) => (!figure ? null : figure.value === null ? unread : write(figure.value));
  return {
    section: section.value,
    serial,
    text: row.fixed?.was.text ?? nameOfRow(row, items),
    from: from.value,
    to: to.value,
    qty: orUnread(qty, (milli) => String(Number(milli) / 1000)),
    unit,
    rate: orUnread(rate),
    mrp: orUnread(mrp),
    amount: text(amount?.value),
    // Nobody knows whether the row has none, or whether it was not seen.
    discount: orUnread(discount),
    tax: orUnread(tax),
    top,
    bottom,
  };
}

const sums = {
  add: (a: string, b: string) => money(toMoney(a)! + toMoney(b)!),
  paiseOf: (text: string) => toMoney(text)!,
};

/** The readers of the phone noted what the page says of tax and payments. Not if they could not read the page. */
export const hasNotes = ({ results, photo }: PageRecord) =>
  !!results.O1?.ok && !!photo?.notes?.length;

/** F5 Q14: answered by the founder on 30 December 2026. What one reader noted about payments, tax or discounts is enough to hold a check back. */
function notesOf(
  notes: NonNullable<PhotoReading["notes"]>,
  byAiAlone: boolean,
): Omit<Notes, "discountPercent"> {
  const has = (name: Exclude<keyof Notes, "discountPercent" | "payments">) =>
    notes.some((note) => note[name]);
  const paid = notes.map(({ payments }) => payments);
  const sums = new Set(paid.map((one) => JSON.stringify(one ?? null)));
  const [payments] = paid;
  const percents = new Set(
    notes.flatMap(({ discountPercent }) => discountPercent ?? []),
  );
  return {
    ...(has("otherPayments") && {
      otherPayments: true,
      // The sum counts only if every reader has the same.
      ...(payments && sums.size === 1 && notes.length > 1 && { payments }),
    }),
    ...(has("advanceUnclear") && { advanceUnclear: true }),
    // F5 Q11: answered by the founder on 30 December 2026. AI does not say whether there is a tax column.
    ...((has("taxUnclear") || byAiAlone) && { taxUnclear: true }),
    ...((has("partDiscount") || percents.size > 1) && { partDiscount: true }),
  };
}

export function asRead(
  page: SeenPage,
  record: PageRecord,
  items: Items,
): ReadPage {
  const { rows, gaps, totals } = page;
  const found = totals.flatMap(({ name, part, figure }) =>
    name === "subtotal" || name === "receipt" || figure.value === null
      ? []
      : [{ name, value: money(figure.value), ...(part && { part }) }],
  );
  const parts = partsOf(found);
  const notes = record.photo?.notes ?? [];
  const known = [
    page.admitted,
    page.discharged,
    page.billDate,
    page.billType,
  ].some(({ value }) => value);
  return {
    isBill: true,
    // Page numbers count only if two readings agree on them.
    printedPage: isTrusted(page.printedPage) ? page.printedPage.value : null,
    printedPages: isTrusted(page.printedPages) ? page.printedPages.value : null,
    header: known
      ? {
          hospital: null,
          city: null,
          admitted: page.admitted.value,
          discharged: page.discharged.value,
          billDate: page.billDate.value,
          // As on one page: "final" wins, because a bill taken for an interim one would end its stay too early.
          billType: page.billType.votes.some(({ value }) => value === "final")
            ? "final"
            : page.billType.value,
        }
      : null,
    billNumber: null,
    pdfCheck: null,
    rows: rows.map((row) => readRowOf(row, items)),
    subtotals: totals.flatMap(({ name, of, figure }) =>
      name === "subtotal" && figure.value !== null
        ? [{ section: of ?? "", amount: money(figure.value) }]
        : [],
    ),
    discountPercent: page.percent.value,
    totals: settle(found, sums),
    ...(parts.length && {
      parts: parts.map(({ name, value, part }) => ({
        name,
        label: part!,
        amount: value,
      })),
    }),
    receipts: totals.flatMap(({ name, of, date, figure }) =>
      name === "receipt" && figure.value !== null
        ? [{ ref: of ?? "", date, amount: money(figure.value) }]
        : [],
    ),
    unread: gaps.map(({ after, reason }) => ({
      afterRow: rows.findIndex(({ id }) => id === after) + 1,
      reason: reason === "language" ? "language" : "blurred",
    })),
    ...notesOf(notes, !!record.ai && !hasNotes(record)),
  };
}
