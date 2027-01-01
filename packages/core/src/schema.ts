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
  /** No heading on its own page stands above it. Only from the readers of the phone. */
  carried?: true;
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
  /** The heading that the page ends on, if it has one. Only from the readers of the phone. */
  lastHeading?: string;
  subtotals: {
    /** No heading of its page stands above it, and it names no section. */
    carried?: true;
    section: string;
    amount: string;
  }[];
  discountPercent: string | null;
  totals: Partial<Record<TotalName, string>>;
  /** Only from the phone: the parts that a total above was made of, such as each of several discounts. */
  parts?: { name: TotalName; label: string; amount: string }[];
  receipts: { ref: string; date: IsoDate | null; amount: string }[];
  /** Rows that are there, but could not be read. */
  unread: { afterRow: number; reason: "language" | "blurred" | "cut_off" }[];
  /** Only from the phone: a line says that somebody pays or has paid, and its amount is not kept. */
  otherPayments?: boolean;
  /** Only from the phone: the amounts of those lines, if every one of them clearly says what was paid. */
  payments?: string[];
  /** Only from the phone: the advances cannot be added up, such as with a refund or a receipt outside their list. */
  advanceUnclear?: boolean;
  /** Only from the phone: tax is printed in more than one line, or in a line whose amount is not kept. */
  taxUnclear?: boolean;
  /** Only from the phone: more than one percentage or a discount on a part is printed. */
  partDiscount?: boolean;
};

/** Who gave a reading. ai_1 is the first AI reading of a figure, ai_2 the next. */
export type Reader =
  "pdf_text" | "paddle" | "tesseract" | "ai_1" | "ai_2" | "ai_3";

/** What one reader saw. Null: it saw the row, but not the figure. */
export type Vote<T> = { reader: Reader; value: T | null };

export type FigureField =
  "qty" | "rate" | "mrp" | "discount" | "tax" | "amount";
export type LineField = "text" | "from" | "to" | FigureField;

/** One row of a photo, with what each reader saw. Money is paise, quantity is thousandths, a percentage is text. */
export type VotedRow = {
  section: string | null;
  /** No heading on its own page stands above it, for any reader. */
  carried?: true;
  /** The heading above it, as each reader saw it. Not in a page saved before F5. */
  sections?: Vote<string>[];
  serial: number | null;
  /** The row number as each reader saw it. Only used to notice that a row is missing. */
  serials: number[];
  /** In % of the height of the straightened page. */
  top: number;
  bottom: number;
  numbers: Partial<Record<FigureField, Vote<number | string>[]>>;
  unit: string | null;
  dates: { from: Vote<IsoDate>[]; to: Vote<IsoDate>[] };
  text: Vote<string>[];
  /** A reader saw one more figure with paise in this row, and could not put it under a column. */
  leftOver: boolean;
  /** Both readers saw the same. One reader alone never makes a figure clear. */
  clear: LineField[];
};

export type VotedTotal = {
  /** A subtotal under no heading of its own page, for every reader. */
  carried?: true;
  name: TotalName | "subtotal" | "receipt";
  /** The label, if it is one discount of several or an amount before or after one. */
  part?: string;
  /** The section of a subtotal, or the number of a receipt. */
  of: string | null;
  date: IsoDate | null;
  /** Both readers saw this date of a receipt. Not in a page that was read before this was kept. */
  dateTwice?: true;
  top: number;
  bottom: number;
  votes: Vote<number>[];
  clear: boolean;
  /** Only if the second reader saw another label here: what it saw. */
  other?: Pick<VotedTotal, "name" | "part" | "of" | "date" | "carried">;
};
