import type { ReadPage, ReadRow, TotalName } from "./schema";

// Checks what AI sent before anything uses it. A page that does not fit is a bad reading. Unknown fields are dropped.

class Wrong extends Error {}

type Fields = Record<string, unknown>;

const fields = (value: unknown): Fields => {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new Wrong();
  return value as Fields;
};
const textOrNull = (value: unknown) => {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string" || value.length > 500) throw new Wrong();
  return value;
};
const text = (value: unknown) => {
  const found = textOrNull(value);
  if (found === null) throw new Wrong();
  return found;
};
const numberOrNull = (value: unknown) => {
  if (value === null || value === undefined) return null;
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Wrong();
  return value;
};
/** A day that exists, as YYYY-MM-DD. */
const dayOrNull = (value: unknown) => {
  const day = textOrNull(value);
  if (day === null) return null;
  const time = Date.parse(`${day}T00:00:00Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    Number.isNaN(time) ||
    new Date(time).toISOString().slice(0, 10) !== day
  )
    throw new Wrong();
  return day;
};
const oneOf = <T extends string>(value: unknown, all: readonly T[]): T => {
  if (!all.includes(value as T)) throw new Wrong();
  return value as T;
};
const list = <T>(value: unknown, most: number, read: (one: unknown) => T) => {
  if (!Array.isArray(value) || value.length > most) throw new Wrong();
  return value.map(read);
};

const totals: TotalName[] = [
  "gross",
  "discount",
  "tax",
  "roundOff",
  "net",
  "credited",
  "balance",
];

function row(value: unknown): ReadRow {
  const one = fields(value);
  return {
    section: textOrNull(one.section),
    serial: numberOrNull(one.serial),
    text: text(one.text),
    from: dayOrNull(one.from),
    to: dayOrNull(one.to),
    qty: textOrNull(one.qty),
    unit: textOrNull(one.unit),
    rate: textOrNull(one.rate),
    mrp: textOrNull(one.mrp),
    amount: textOrNull(one.amount),
    discount: textOrNull(one.discount),
    tax: textOrNull(one.tax),
    top: numberOrNull(one.top),
    bottom: numberOrNull(one.bottom),
  };
}

/** The page, or null if it does not fit. */
export function toReadPage(value: unknown): ReadPage | null {
  try {
    const page = fields(value);
    if (typeof page.isBill !== "boolean") throw new Wrong();
    const header = page.header === null ? null : fields(page.header);
    const money = fields(page.totals);
    return {
      isBill: page.isBill,
      printedPage: numberOrNull(page.printedPage),
      printedPages: numberOrNull(page.printedPages),
      header: header && {
        hospital: textOrNull(header.hospital),
        city: textOrNull(header.city),
        admitted: dayOrNull(header.admitted),
        discharged: dayOrNull(header.discharged),
        billDate: dayOrNull(header.billDate),
        billType:
          header.billType === null
            ? null
            : oneOf(header.billType, ["interim", "final"] as const),
      },
      billNumber: textOrNull(page.billNumber),
      pdfCheck:
        page.pdfCheck === null
          ? null
          : oneOf(page.pdfCheck, ["passed", "failed"] as const),
      rows: list(page.rows, 200, row),
      subtotals: list(page.subtotals, 50, (value) => {
        const one = fields(value);
        return { section: text(one.section), amount: text(one.amount) };
      }),
      discountPercent: textOrNull(page.discountPercent),
      totals: Object.fromEntries(
        totals.flatMap((name) => {
          const amount = textOrNull(money[name]);
          return amount === null ? [] : [[name, amount]];
        }),
      ),
      receipts: list(page.receipts, 50, (value) => {
        const one = fields(value);
        return {
          ref: text(one.ref),
          date: dayOrNull(one.date),
          amount: text(one.amount),
        };
      }),
      unread: list(page.unread, 200, (value) => {
        const one = fields(value);
        const afterRow = numberOrNull(one.afterRow);
        if (afterRow === null) throw new Wrong();
        return {
          afterRow,
          reason: oneOf(one.reason, [
            "language",
            "blurred",
            "cut_off",
          ] as const),
        };
      }),
    };
  } catch (error) {
    if (error instanceof Wrong) return null;
    throw error;
  }
}
