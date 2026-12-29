import type { ErrorCode, ReadPage, ReadRow, TotalName } from "@bill-check/core";
import { Refusal } from "./errors";
import type { PageReader, Server } from "./handle";

// Stands in for the AI until F8. It knows the answers of the made-up bills, and gives any other answer on request. Only
// the test build uses it: on the live site it would show invented figures for a real bill.

/** What the test build adds to a request: which made-up page it is, and what the server should say. */
export const label = "x-made-up";
export type Label = {
  file?: string;
  page?: number;
  /** The upper or lower half of a long page. */
  half?: 1 | 2;
  say?: ErrorCode;
};

/** The answers of one made-up bill, as test-bills/ keeps them. */
type Key = {
  files: string[];
  pages: number;
  header: { hospital: string; admitted: string; discharged: string };
  lines: {
    no: number;
    page: number;
    section: string;
    item: string;
    qty: number;
    rate: number;
    amount: number;
    mrp: number | null;
    date: string;
    end_date: string;
    top?: number;
    bottom?: number;
  }[];
  subtotals: Record<string, number>;
  totals: Record<string, unknown> & {
    receipts?: { no: string; date: string; amount: number }[];
  };
};

const money = (paise: number) => (paise / 100).toFixed(2);

const names: [string, TotalName][] = [
  ["gross", "gross"],
  ["discount", "discount"],
  ["net", "net"],
  ["advance_credited", "credited"],
  // The harder bills name it so.
  ["advance", "credited"],
  ["balance", "balance"],
];

export function toPage(key: Key, page: number): ReadPage {
  const lines = key.lines.filter((line) => line.page === page);
  const last = page === key.pages;
  return {
    isBill: true,
    printedPage: page,
    printedPages: key.pages,
    header:
      page === 1
        ? {
            hospital: key.header.hospital,
            city: null,
            admitted: key.header.admitted,
            discharged: key.header.discharged,
            billDate: null,
            billType: null,
          }
        : null,
    billNumber: null,
    pdfCheck: null,
    rows: lines.map((line): ReadRow => ({
      section: line.section,
      serial: line.no,
      text: line.item,
      from: line.date,
      to: line.end_date,
      qty: String(line.qty),
      unit: null,
      rate: money(line.rate),
      mrp: line.mrp === null ? null : money(line.mrp),
      amount: money(line.amount),
      discount: null,
      tax: null,
      top: line.top ?? null,
      bottom: line.bottom ?? null,
    })),
    subtotals: Object.entries(key.subtotals)
      .filter(
        ([section]) =>
          key.lines.findLast((line) => line.section === section)?.page === page,
      )
      .map(([section, amount]) => ({ section, amount: money(amount) })),
    discountPercent: null,
    totals: last
      ? Object.fromEntries(
          names.flatMap(([from, to]) => {
            const amount = key.totals[from];
            return typeof amount === "number" ? [[to, money(amount)]] : [];
          }),
        )
      : {},
    receipts: last
      ? (key.totals.receipts ?? []).map(({ no, date, amount }) => ({
          ref: no,
          date,
          amount: money(amount),
        }))
      : [],
    unread: [],
  };
}

function labelOf(request: Request): Label {
  const text = request.headers.get(label);
  return text ? (JSON.parse(text) as Label) : {};
}

/** A server with made-up AI. "keys" gives the answers of all made-up bills. */
export function standIn(keys: () => Promise<Key[]>): Server {
  const ai: PageReader = {
    tag: "made-up",
    async read(asked, request) {
      const { file, page = 1, half } = labelOf(request);
      const key = (await keys()).find(({ files }) => files.includes(file!));
      if (!key) throw new Refusal("UNREADABLE");
      const number = key.files.length > 1 ? key.files.indexOf(file!) + 1 : page;
      const found = toPage(key, number);
      if (asked.kind === "text") return { ...found, pdfCheck: "passed" };
      if (asked.look !== "half") return found;
      const { rows } = found;
      const middle = Math.ceil(rows.length / 2);
      return half === 1
        ? {
            ...found,
            rows: rows.slice(0, middle + 2),
            totals: {},
            receipts: [],
          }
        : { ...found, rows: rows.slice(middle - 3), header: null };
    },
  };
  return {
    ai,
    secret: "made-up, for tests only",
    now: () => Date.now(),
    async before(request) {
      const { say } = labelOf(request);
      if (say) {
        const later = {
          DAILY_LIMIT: 21_600,
          MONTHLY_LIMIT: 345_600,
          COST_LIMIT: 345_600,
        };
        throw new Refusal(say, later[say as keyof typeof later]);
      }
    },
  };
}
