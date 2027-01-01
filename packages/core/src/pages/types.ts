import type { Line } from "../bill";
import type { TotalName } from "../schema";

// What the page rules of F4 are given, and what they answer. Each rule is a function of its own: it takes the pages and
// the answers so far, and returns its question, or null. When it is not sure, it returns null.

/** A page, whatever its number is now: its file, and its number in that file. */
export type Place = { file: number; at: number };

export const isSame = (a: Place, b: Place) =>
  a.file === b.file && a.at === b.at;

export type PageView = Place & {
  /** Its number in the bill as it is arranged now. */
  number: number;
  /** Every row of it was seen. */
  read: boolean;
  isPhoto: boolean;
  lines: Line[];
  subtotals: { section: string | null; paise: number }[];
  /** The page number that it prints, only if it is sure: from PDF text, or the same in two readings. */
  printed: { page: number; of: number | null } | null;
  /** Some reading saw a page number, sure or not. */
  sawNumber: boolean;
  /** The bill number that it prints, only if it is sure. */
  billNumber: string | null;
  totals: Partial<Record<TotalName, number>>;
  hasStayDates: boolean;
  header: {
    hospital: string | null;
    admitted: string | null;
    billDate: string | null;
  };
  /** Some reader saw a quantity or a rate, or its column. */
  hasQtyOrRate: boolean;
  /** The first row and the last one, only if their numbers are sure. */
  firstSerial: number | null;
  lastSerial: number | null;
  /** Every row has a sure number, and they go up. */
  serialsGoUp: boolean;
  /** Its first row stands under no heading of its own. */
  carriesOn: boolean;
  /** It has text and no money figure, and no row was read on it. */
  noMoney: boolean;
  /** The family chose to keep such a page. */
  kept: boolean;
};

export type PageAnswer =
  | { ask: "two_bills"; pages: Place[]; answer: "chosen" | "one_bill" }
  | { ask: "same_page"; pages: Place[]; answer: "kept_one" | "different" }
  | {
      ask: "missing";
      printedPage: number | null;
      afterPage: Place | null;
      answer: "do_not_have";
    }
  /** "pages" is the order that the family chose, the first one first. */
  | { ask: "order"; pages: Place[] }
  | { ask: "every_page"; answer: "yes" | "not_sure" | "added" }
  | { ask: "summary_bill"; answer: "seen" };

/** A page that an answer took out of the bill. */
export type Removed = Place & {
  why: "other_bill" | "copy" | "not_bill";
  /** The page number that it printed, if that was sure. */
  printedPage: number | null;
};

/** One of the bills that were found in the pages. */
export type OneBill = {
  pages: Place[];
  numbers: number[];
  hospital: string | null;
  date: string | null;
  totalPaise: number | null;
};

export type PageQuestion =
  | { ask: "two_bills"; bills: OneBill[] }
  | { ask: "same_page"; pages: [Place, Place]; numbers: [number, number] }
  | {
      ask: "missing";
      /** The printed numbers that are absent. Empty if only the row numbers show it. */
      printedPages: number[];
      of: number | null;
      /** The page before the gap and the one after it, with what they print. */
      before: { number: number; printed: number | null; place: Place } | null;
      after: { number: number; printed: number | null } | null;
      /** Only from row numbers: the last one before the gap and the first after it. */
      rows: { last: number; next: number } | null;
      /** The pages with no page number that were not read. One of them can be a page that seems to be missing. */
      unreadPages: Place[];
    }
  | { ask: "order"; pages: [Place, Place]; numbers: [number, number] }
  | { ask: "summary_bill" }
  | { ask: "not_bill"; page: Place; number: number }
  | { ask: "every_page" };

export type PageRule = (
  pages: PageView[],
  answers: PageAnswer[],
  /** Printed page numbers of pages that are not part of the bill, and are here all the same. */
  aside: number[],
) => PageQuestion | null;

/** A page that the family kept although it charges nothing. It counts for no number, total or proof. */
export const isBillPage = (page: PageView) => !(page.noMoney && page.kept);

export const finalTotals = ({ totals }: PageView) =>
  (["gross", "net"] as const).flatMap((name) =>
    totals[name] === undefined ? [] : [{ name, paise: totals[name] }],
  );
