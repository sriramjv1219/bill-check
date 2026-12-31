import type { LineEdit } from "../reading";
import type {
  FigureField,
  IsoDate,
  Reader,
  ReadPage,
  TotalName,
  Vote,
} from "../schema";

// How far each figure of a bill can be trusted. No reader is asked how sure it is: what counts is what happened to the
// figure.

export type Trust =
  /** Copied from the text of a PDF. */
  | "exact_text"
  /** Two different readings gave the same. */
  | "read_twice"
  /** A sum proves it, see "proof". */
  | "adds_up"
  /** The family set it right. */
  | "corrected"
  | "read_once"
  | "disputed";

/** The sum behind "adds_up". Quantity x rate, the printed total of the group, or a money rule. */
export type Proof = "product" | "total" | "money";

export type Figure<T> = {
  /** What a family is shown. Null if no reading has it. */
  value: T | null;
  trust: Trust;
  /** What each reading saw, so that nothing is lost when a sum changes the value. */
  votes: Vote<T>[];
  proof?: Proof;
  /** Only if a money rule changed the value: what was read. */
  readAs?: T | null;
  /** A money rule would change it, and AI has to read it first. */
  waits?: true;
};

export type Money = Figure<number>;

export type SeenRow = {
  /** Made once, and kept through later readings. */
  id: string;
  page: number;
  /** Copied from PDF text. Then nothing here changes it. */
  exact: boolean;
  /** Every reading that has the row. */
  readers: Reader[];
  /** The readings that cover this part of the page and do not have the row. */
  lackedBy: Reader[];
  section: Figure<string>;
  serial: number | null;
  /** In % of the height of the page, from a reader of the phone if one saw it. */
  top: number | null;
  bottom: number | null;
  unit: string | null;
  text: Figure<string>;
  from: Figure<IsoDate>;
  to: Figure<IsoDate>;
  /** Not here: the page does not print it. Paise, thousandths, or a percentage as text. */
  figures: Partial<Record<FigureField, Figure<number | string>>>;
  /** A figure with paise in the row belongs to no column. */
  leftOver: boolean;
  /** Two readings agree on the printed row number. */
  serialTwice: boolean;
  /** What the readings say together, before any sum changes it. */
  read?: Pick<LineEdit, "qtyMilli" | "ratePaise" | "amountPaise">;
  /** Only for a row that the family set right. */
  fixed?: Pick<LineEdit, "text" | "qtyMilli" | "ratePaise" | "amountPaise"> & {
    was: Omit<LineEdit["was"], "source">;
  };
};

export type SeenTotal = {
  id: string;
  page: number;
  exact: boolean;
  name: TotalName | "subtotal" | "receipt";
  part?: string;
  /** The section of a subtotal, or the number of a receipt. */
  of: string | null;
  /** The number of a receipt as the second reader has it, if it is another one. */
  alsoOf?: string | null;
  date: IsoDate | null;
  /** Two readings have this date of a receipt. */
  dateTwice?: true;
  top: number | null;
  bottom: number | null;
  figure: Money;
};

/** Where something is that nobody could read: the row that stands above it, or null at the top of the page. */
export type Gap = { after: string | null; reason: "language" | "other" };

export type SeenPage = {
  number: number;
  photo: boolean;
  rows: SeenRow[];
  gaps: Gap[];
  /** No reader finished it, so there can be more rows at its top and end than those that were seen. */
  isUnfinished: boolean;
  totals: SeenTotal[];
  /** The discount in percent, as it is printed. */
  percent: Figure<string>;
  admitted: Figure<IsoDate>;
  discharged: Figure<IsoDate>;
  billDate: Figure<IsoDate>;
  billType: Figure<"interim" | "final">;
  /** The printed page number, and how many pages it says there are. */
  printedPage: Figure<number>;
  printedPages: Figure<number>;
  /** The heading that goes on after this page. */
  section: string | null;
  /** Rows that a money rule took out, because they were read twice: the row that stands above each. */
  removed: (string | null)[];
};

/**
 * What AI saw of a page: all of it, or a part that was cut out. "ai_1" is always the whole page. A cut-out is "ai_2",
 * also if it is the first that AI sees of the page, and "ai_3" is the third look.
 */
export type AiReading =
  | { reader: "ai_1"; page: ReadPage; only: null }
  | {
      reader: "ai_2" | "ai_3";
      page: ReadPage;
      /** The rows that the picture holds, from top to bottom. Null: all of the page. */
      only: { want: "rows" | "totals" | "dates"; ids: string[] } | null;
    };
