import type { PhotoReading } from "../device-reading/read-photo";
import { firstPage } from "../device-reading/rows";
import { newPage, type PageRecord } from "../reading";
import type {
  FigureField,
  IsoDate,
  ReadPage,
  ReadRow,
  TotalName,
  VotedRow,
  VotedTotal,
} from "../schema";
import { seePage } from "./see-page";
import { settleBill } from "./settle-bill";
import type { AiReading, Money, SeenPage } from "./types";

// Makes what the readers saw of a photo, for tests. Figures are in rupees, as they are printed.

type Figures = {
  qty?: number | null;
  rate?: number | null;
  mrp?: number | null;
  amount?: number | null;
  discount?: number | null;
  tax?: number | null;
};
export type MadeUpRow = {
  name?: string;
  section?: string | null;
  from?: IsoDate | null;
  serial?: number | null;
  leftOver?: boolean;
  /** What each reader saw. Null: it does not have the row. Not given: as the other. */
  paddle?: Figures | null;
  tesseract?: Figures | null;
} & Figures;

const scale = (name: string, value: number) =>
  Math.round(value * (name === "qty" ? 1000 : 100));
const names = ["qty", "rate", "mrp", "amount", "discount", "tax"] as const;

function votedRow(row: MadeUpRow, i: number, printed: Set<string>): VotedRow {
  const saw = (["paddle", "tesseract"] as const).flatMap((reader) =>
    row[reader] === null ? [] : [{ reader, own: { ...row, ...row[reader] } }],
  );
  const vote = <T>(value: T | null) =>
    saw.map(({ reader }) => ({ reader, value }));
  return {
    section: row.section ?? null,
    sections: vote(row.section ?? null),
    serial: row.serial ?? null,
    serials: [],
    top: 20 + 2 * i,
    bottom: 21 + 2 * i,
    numbers: Object.fromEntries(
      names
        .filter((name) => printed.has(name))
        .map((name) => [
          name,
          saw.map(({ reader, own }) => ({
            reader,
            value: own[name] == null ? null : scale(name, own[name]),
          })),
        ]),
    ),
    unit: null,
    dates: { from: vote(row.from ?? null), to: vote(row.from ?? null) },
    text: vote(row.name ?? `Item ${"abcdefghijklmnop"[i]}`.repeat(2)),
    leftOver: row.leftOver ?? false,
    clear: [],
  };
}

export type MadeUpTotal = {
  name: TotalName | "subtotal" | "receipt";
  of?: string;
  part?: string;
  value: number;
  /** What the second reader saw instead. Null: nothing. */
  second?: number | null;
  /** The number of a receipt as the second reader has it, if it differs. */
  otherOf?: string;
  /** The date of a receipt, as both readers have it. */
  date?: string;
  /** The number of the row that it stands below. */
  below?: number;
};

const votedTotal = (
  { name, of, part, value, second, below, otherOf, date }: MadeUpTotal,
  i: number,
): VotedTotal => ({
  name,
  ...(part && { part }),
  of: of ?? null,
  ...(otherOf && {
    other: { name, of: otherOf, date: null },
  }),
  date: date ?? null,
  ...(date && { dateTwice: true as const }),
  top: below === undefined ? 70 + 2 * i : 20 + 2 * below - 0.9,
  bottom: below === undefined ? 71 + 2 * i : 20 + 2 * below - 0.1,
  votes: [
    { reader: "paddle", value: scale("", value) },
    ...(second === null
      ? []
      : [{ reader: "tesseract" as const, value: scale("", second ?? value) }]),
  ],
  clear: false,
});

export type MadeUpPage = {
  rows: MadeUpRow[];
  totals?: MadeUpTotal[];
  gaps?: number[];
  percent?: string;
};

export function photoOfPage({
  rows,
  totals = [],
  gaps = [],
  percent,
}: MadeUpPage): PhotoReading {
  const printed = new Set<string>(["qty", "rate", "amount"]);
  for (const row of rows)
    for (const one of [row, row.paddle, row.tesseract])
      for (const name of names) if (one?.[name] != null) printed.add(name);
  const readers = ["paddle", "tesseract"] as const;
  return {
    why: null,
    missingRows: gaps.length > 0,
    gaps,
    noMoney: false,
    rows: rows.map((row, i) => votedRow(row, i, printed)),
    totals: totals.map(votedTotal),
    headers: readers.map((reader) => ({
      reader,
      page: {
        header: null,
        billNumber: null,
        printedPage: null,
        printedPages: null,
      },
    })),
    discountPercent: percent ?? null,
    notes: readers.map((reader) => ({
      reader,
      discountPercent: percent ?? null,
    })),
    carry: firstPage,
  };
}

export const photoRecord = (page: MadeUpPage, at = 1): PageRecord => ({
  ...newPage(0, at, "photo"),
  photo: photoOfPage(page),
  results: { O1: { ok: true, why: null } },
});

type AiRow = { name: string; section?: string } & Partial<
  Record<FigureField, string | null>
>;

/** A page or cut-out as AI answers. */
export const readOf = (
  rows: AiRow[],
  more: Partial<ReadPage> = {},
): ReadPage => ({
  isBill: true,
  printedPage: null,
  printedPages: null,
  header: null,
  billNumber: null,
  pdfCheck: null,
  rows: rows.map(({ name, section, ...figures }): ReadRow => ({
    section: section ?? null,
    serial: null,
    text: name,
    from: null,
    to: null,
    qty: null,
    unit: null,
    rate: null,
    mrp: null,
    amount: null,
    discount: null,
    tax: null,
    top: null,
    bottom: null,
    ...figures,
  })),
  subtotals: [],
  discountPercent: null,
  totals: {},
  receipts: [],
  unread: [],
  ...more,
});

/** A cut-out of the first row of the first page, as AI answers. F5 Q4: before that, no amount is corrected. */
export const firstRowByAi = (
  name: string,
  qty: string,
  rate: string | null,
  amount: string | null,
): Extract<AiReading, { only: unknown }> & { page: ReadPage } => ({
  reader: "ai_2",
  page: readOf([{ name, section: "Pharmacy", qty, rate, amount }]),
  only: { want: "rows", ids: ["1.p0"] },
});

/** The same, in a page that is kept. */
export const withFirstRowByAi = (
  record: PageRecord,
  ...row: Parameters<typeof firstRowByAi>
): PageRecord => ({
  ...record,
  crops: [
    {
      want: "rows",
      why: "rows_disagree",
      ids: ["1.p0"],
      around: ["1.p0"],
      page: firstRowByAi(...row).page,
    },
  ],
});

/** What was seen of each page, before anything is decided. AI saw the first page. */
export function seenOf(pages: MadeUpPage[], ai: AiReading[] = []): SeenPage[] {
  let before: string | null = null;
  return pages.map((page, i) => {
    const seen = seePage(
      i + 1,
      photoRecord(page, i + 1),
      i ? [] : ai,
      before,
      () => false,
    );
    before = seen.rows.at(-1)?.section.value ?? before;
    return seen;
  });
}

/** The pages of a bill after all decisions. */
export const settled = (pages: MadeUpPage[], ai: AiReading[] = []) =>
  settleBill(seenOf(pages, ai));

/** One figure in short: its value in rupees or as a quantity, and how far it is trusted. */
export const short = (figure: Money | SeenFigure | undefined, by = 100) =>
  figure
    ? `${figure.value === null ? "-" : Number(figure.value) / by} ${figure.trust}${figure.proof ? ` by ${figure.proof}` : ""}`
    : "not printed";
type SeenFigure = NonNullable<SeenPage["rows"][number]["figures"]["qty"]>;
