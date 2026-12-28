// The types that the readers, the server and the screens share. Money is whole paise, quantity is whole thousandths.

/** YYYY-MM-DD, and a day that exists. */
export type IsoDate = string;

/**
 * A piece of text and where it is, in % of the page: from the left of its width, and from the top of its height. The
 * score of a photo reader only drops noise. It never makes a figure trusted.
 */
export type Word = {
  text: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
  score: number | null;
  /** Known only for a PDF. */
  bold?: boolean;
};

/** All text of one page. The shape is its width divided by its height. */
export type PageText = { words: Word[]; shape: number };

export type TotalName =
  "gross" | "discount" | "tax" | "roundOff" | "net" | "credited" | "balance";

export type Header = {
  hospital: string | null;
  city: string | null;
  admitted: IsoDate | null;
  discharged: IsoDate | null;
  billDate: IsoDate | null;
  billType: "interim" | "final" | null;
};

/**
 * One row as it is printed, so a figure is still text here. Null means that the row was seen, but not this figure.
 * There is no field for a patient's name, number, phone or address.
 */
export type ReadRow = {
  section: string | null;
  serial: number | null;
  text: string;
  from: IsoDate | null;
  to: IsoDate | null;
  qty: string | null;
  unit: string | null;
  rate: string | null;
  mrp: string | null;
  amount: string | null;
  discount: string | null;
  tax: string | null;
  /** In % of the page's height. */
  top: number | null;
  bottom: number | null;
};

/** One page, as read by one reader. */
export type ReadPage = {
  isBill: boolean;
  printedPage: number | null;
  printedPages: number | null;
  header: Header | null;
  /** Used on the phone to tell two bills apart. Never saved with us, and never sent. */
  billNumber: string | null;
  /** Whether a PDF page was complete. Null for a photo. */
  pdfCheck: "passed" | "failed" | null;
  rows: ReadRow[];
  subtotals: { section: string; amount: string }[];
  discountPercent: string | null;
  totals: Partial<Record<TotalName, string>>;
  receipts: { ref: string; date: IsoDate | null; amount: string }[];
  /** Rows that are there, but could not be read. */
  unread: { afterRow: number; reason: "language" | "blurred" | "cut_off" }[];
};
