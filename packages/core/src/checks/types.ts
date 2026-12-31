import type { Category } from "../categories";
import type { IsoDate, TotalName } from "../schema";

export const checkIds = [
  "CAL-01",
  "CAL-02",
  "CAL-03",
  "CAL-04",
  "CAL-06",
  "CAL-07",
  "RX-01",
  "CON-04",
  "LOS-01",
  "LOS-03",
  "RM-02",
  "ROOM-OVERLAP",
  "DAILY-EXCESS",
  "DUP-01",
  "RX-03",
  "UNEXPLAINED",
] as const;
export type CheckId = (typeof checkIds)[number];

export type FindingClass = "likely_error" | "worth_asking";

export type Rule = {
  checkId: CheckId;
  setting: "live" | "shadow" | "off";
  /** A role, never a person's name. */
  owner: string;
  source: {
    kind:
      | "arithmetic"
      | "printed_on_bill"
      | "stay_dates"
      | "billing_practice"
      | "regulation";
    note: string;
    link: string | null;
  };
  from: IsoDate;
  until: IsoDate | null;
  reviewedOn: IsoDate;
  reviewBy: IsoDate;
  passedOn: IsoDate | null;
  history: {
    version: number;
    on: IsoDate;
    by: string;
    what: string;
    why: string;
  }[];
  /** The strongest wording the check may use. */
  class: FindingClass;
  /** How far two figures may differ and still agree. */
  allowancePaise: number;
  allowancePercent: number;
  /** Only for DAILY-EXCESS: the groups whose per-day charges it covers. */
  categories?: Category[];
};
export type RulesFile = { version: number; rules: Rule[] };

/** A discount or tax printed on one line. "unread": something is printed, and it is no figure we know. */
// A bare figure, such as "5.00" under "GST %", can be rupees or a percentage: then both are set.
export type Less =
  | { paise: number; basisPoints?: number }
  | { paise?: number; basisPoints: number }
  | "unread";

export type CheckLine = {
  id: string;
  page: number;
  /** The printed row number, or null. */
  serial: number | null;
  /** Counted on the page, from 1. Shown when there is no row number. */
  at: number;
  section: string | null;
  category: Category;
  itemId: string | null;
  /** Charged once for each day, by the item list. */
  perDay: boolean;
  /** The generic name, strength and form of a medicine from the item list. */
  drug: string | null;
  text: string;
  from: IsoDate | null;
  to: IsoDate | null;
  unit: string | null;
  qtyMilli: number | null;
  ratePaise: number | null;
  mrpPaise: number | null;
  amountPaise: number | null;
  discount: Less | null;
  tax: Less | null;
  /** Figures that are printed, but could not be read as a number. */
  unreadFigures: ("qty" | "rate" | "mrp")[];
  /** On a photo: a figure with paise on the row belongs to no column that we know. */
  unplaced?: boolean;
  /** The family changed it. */
  corrected: boolean;
  /** Figures that were worked out from the total, with what was read. */
  readAs?: Partial<Record<"qty" | "rate" | "amount", number | null>>;
};

/** The page on which a total is printed, for the sentence of a point about it. */
export const pageOfTotal = (
  { totalPages }: CheckBill,
  name: TotalName,
): { page?: string } => {
  const page = totalPages[name];
  return page === undefined ? {} : { page: String(page) };
};

export type CheckBill = {
  lines: CheckLine[];
  subtotals: { section: string | null; paise: number; page: number }[];
  totals: Partial<Record<TotalName, number>>;
  /** The last page that prints each of these totals. None where no page prints the figure under that name. */
  totalPages: Partial<Record<TotalName, number>>;
  /** The totals that were worked out from the other figures, with what was read. */
  totalsReadAs?: Partial<Record<TotalName, number | null>>;
  discountBasisPoints: number | null;
  /** More than one discount or percentage is printed, or the percentage names only a part of the bill. */
  partDiscount: boolean;
  /** The lines are printed with the discount already taken off. */
  discountInLines: boolean;
  receipts: { ref: string; date?: IsoDate | null; paise: number }[];
  /** A line says that somebody pays or has paid, and its amount is not among the totals or receipts. */
  otherPayments: boolean;
  /** What others have paid, beside the advance, one figure for each payment. Empty if that is not known. */
  paymentsPaise: number[];
  /** A refund, a second line of advance, or a receipt outside a list of advances: the advances cannot be added up. */
  advanceUnclear: boolean;
  /** Tax is printed in more than one line, or in a line whose amount is not kept. */
  taxUnclear: boolean;
  admitted: IsoDate | null;
  discharged: IsoDate | null;
  billDate: IsoDate | null;
  billType: "interim" | "final" | null;
  /** The family changed the admission or discharge date. */
  datesCorrected: boolean;
  /** The printed page numbers show that a page is not here. */
  pageNumbersSkip: boolean;
  /** Pages that are not read, or only in part. */
  gapPages: number[];
  /** Places where a row is known to be, and nobody could read it. */
  unreadRows: { page: number; section: string | null }[];
  /** Two pages have the same rows, such as one that was added twice. */
  repeatedPages: boolean;
  /** Every page of the bill is proven to be here. */
  pagesProven: boolean;
  /** F4 S63.3: the family said that every page is here. CAL-02 and CAL-03 run on their word, and ask at most. */
  pagesByWord?: boolean;
};

export type Reason =
  | "missing_page"
  | "pages_unproven"
  | "not_printed"
  | "unread_row"
  | "dates_unknown"
  | "part_discount"
  | "hours"
  | "figure_not_read"
  | "unplaced_figure"
  | "nested_subtotals"
  | "payments_unclear"
  | "totals_unclear"
  | "repeated_page"
  | "switched_off"
  | "room_not_named";

export type NotRun = {
  checkId: CheckId;
  reason: Reason;
  pages: number[];
  /** The lines it could not run on. Empty: the whole check, or a whole section. */
  lineIds: string[];
  /** For CAL-02. */
  section?: string;
};

/** What a check found, before it is given its class and wording. */
export type Raw = {
  /** One point for each group, such as one item or one section. */
  group: string;
  /** Empty for a point about a total. */
  lineIds: string[];
  /** What is at stake on each line. Empty for a point about a total. */
  perLine: Record<string, number>;
  atStakePaise: number;
  template: string;
  values: Record<string, string>;
  /** "Worth asking" at most, such as after a correction. */
  soft?: boolean;
};

export type Result = { found: Raw[]; notRun: Omit<NotRun, "checkId">[] };
export type Check = (bill: CheckBill, rule: Rule) => Result;

export type Finding = {
  key: string;
  checkId: CheckId;
  class: FindingClass;
  lineIds: string[];
  places: { page: number; serial: number | null; at: number }[];
  /** On photos: which rows these are, whatever is found above them later. In the order of the lines. */
  rowIds?: string[];
  atStakePaise: number;
  perLine: Record<string, number>;
  /** ICU, operation theatre, procedure, anaesthesia or blood. */
  complex: boolean;
  /** What we saw, one sentence for each case in the group. */
  cases: {
    template: string;
    values: Record<string, string>;
    /** The lines that the sentence speaks of. */
    lineIds: string[];
  }[];
  rulesVersion: number;
};

/**
 * Q10: decided by the founder. A difference is a point only if the family is charged more, or credited less, than the bill's own
 * figures give. "due" and "printed" are what the family has to pay.
 */
export const againstFamily = (
  printed: number,
  due: number,
  allowance: number,
) => printed - due > allowance;
