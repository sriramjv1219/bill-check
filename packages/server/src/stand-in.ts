import type {
  ErrorCode,
  Look,
  ReadPage,
  ReadRow,
  TotalName,
} from "@bill-check/core";
import { Refusal } from "./errors";
import type { PageReader, Server } from "./handle";

// Stands in for the AI until F8. It knows the answers of the made-up bills, and gives any other answer on request. Only
// the test build uses it: on the live site it would show invented figures for a real bill.

/** The test asked for something that cannot be. The app never causes this answer, and forced.ts reports it. */
export class MistakeOfTest extends Refusal {
  constructor(what: string) {
    super("BAD_REQUEST");
    this.message = `A mistake of the test: ${what}`;
  }
}

/** What the test build adds to a request: which made-up page it is, and what the server should say. */
export const label = "x-made-up";
export type Label = {
  file?: string;
  page?: number;
  /** The upper or lower half of a long page. */
  half?: 1 | 2;
  say?: ErrorCode;
  /** Which parts of the page a cut-out shows, in % of its height. The real AI sees them in the picture. */
  parts?: { top: number; bottom: number }[];
  /** What the made-up AI gets wrong. */
  misreads?: Misread[];
  /** Whether a second AI takes the second looks. */
  secondReader?: "same" | "other";
  /** AI points at the wrong columns of a PDF, and its answer fails the check. */
  pointsWrong?: boolean;
};

/** One planted mistake: a figure of a line, a total by its name, or a stay date. */
export type Misread = {
  /** The file it is about, for a check with more than one made-up bill. Without it, the mistake is on every bill. */
  file?: string;
  page: number;
  /** The number of a line. Without it, "field" names a total, "admitted" or "discharged". */
  line?: number;
  field: string;
  /** As AI writes it. Null: it did not see the figure. "gone": it did not see the row. "twice": it gave the row twice. */
  value: string | null;
  /** In which looks. Without it in all of them, as an AI does that repeats its mistake. */
  looks?: Look[];
};

/** The answers of one made-up bill, as test-bills/ keeps them. */
type Key = {
  /** What the paper does not show, from test-bills/not-printed.json. AI cannot see it either. */
  notPrinted?: (keyof ReadRow)[];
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

const kept = ["gone", "twice"];

/** Why a misread would change nothing. Such a test would pass without what it is about. */
function whyNothing(
  { line, field, value, looks }: Misread,
  page: ReadPage | null,
  { notPrinted = [] }: Pick<Key, "notPrinted">,
): string | null {
  if (!page) return "no such page";
  if (looks && !looks.length) return "in no look";
  const orSame = (now: string | null | undefined) =>
    (now ?? null) === value ? "it is printed so" : null;
  if (line !== undefined) {
    const row = page.rows.find(({ serial }) => serial === line);
    if (!row) return "no such line";
    if (kept.includes(value ?? "")) return null;
    if (!(field in row)) return "no such field";
    if (notPrinted.includes(field as keyof ReadRow)) return "not printed";
    return orSame(row[field as keyof ReadRow] as string | null);
  }
  if (kept.includes(value ?? "")) return "no line";
  if (field === "admitted" || field === "discharged")
    return page.header ? orSame(page.header[field]) : "no dates on this page";
  const printed =
    page.subtotals.find(({ section }) => section === field)?.amount ??
    page.receipts.find(({ ref }) => ref === field)?.amount ??
    page.totals[field as TotalName];
  return printed === undefined ? "no such total" : orSame(printed);
}

/** The page with the mistakes that this look makes. */
export function withMisreads(
  found: ReadPage,
  misreads: Misread[],
  look: Look,
): ReadPage {
  const page = structuredClone(found);
  for (const { line, field, value, looks } of misreads) {
    if (looks && !looks.includes(look)) continue;
    if (line !== undefined) {
      const at = page.rows.findIndex(({ serial }) => serial === line);
      // Another misread of this look can have taken the row out.
      if (at < 0) continue;
      if (value === "gone") page.rows.splice(at, 1);
      // What is planted on this line after it changes the upper of the two.
      else if (value === "twice")
        page.rows.splice(at, 0, structuredClone(page.rows[at]!));
      else Object.assign(page.rows[at]!, { [field]: value });
    } else if (field === "admitted" || field === "discharged") {
      if (page.header) page.header[field] = value;
    } else {
      const section = page.subtotals.find((one) => one.section === field);
      const receipt = page.receipts.find(({ ref }) => ref === field);
      if (section && value) section.amount = value;
      else if (section)
        page.subtotals = page.subtotals.filter((one) => one !== section);
      else if (receipt && value) receipt.amount = value;
      else if (receipt)
        page.receipts = page.receipts.filter((one) => one !== receipt);
      else if (value === null) delete page.totals[field as TotalName];
      else page.totals[field as TotalName] = value;
    }
  }
  return page;
}

/** What a cut-out shows of a page. AI gives only what was asked for. */
export function cutOut(
  page: ReadPage,
  want: "rows" | "totals" | "dates",
  parts: Label["parts"],
): ReadPage {
  const isIn = ({ top, bottom }: ReadRow) => {
    if (!parts) return true;
    // The answers of a turned photo do not say where its rows are. To give all of them would hide a wrong cut-out.
    if (top === null || bottom === null) throw new MistakeOfTest("no places");
    const middle = (top + bottom) / 2;
    return parts.some((part) => middle > part.top && middle < part.bottom);
  };
  const none = { rows: [], subtotals: [], totals: {}, receipts: [] };
  const bare = { ...page, header: null, printedPage: null, printedPages: null };
  if (want === "dates") return { ...bare, ...none, header: page.header };
  if (want === "totals") return { ...bare, rows: [] };
  return {
    ...bare,
    ...none,
    // The heading of a section, and where a row lies on the page, are not in the picture.
    rows: page.rows
      .filter(isIn)
      .map((row) => ({ ...row, section: null, top: null, bottom: null })),
  };
}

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
    // "Less: Discount (10%)"
    discountPercent:
      last && key.totals.discount_percent
        ? `${key.totals.discount_percent as number}%`
        : null,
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

/** The page without what the paper does not show. */
const asPrinted = (page: ReadPage, { notPrinted = [] }: Key): ReadPage => ({
  ...page,
  rows: page.rows.map((row) => ({
    ...row,
    ...Object.fromEntries(notPrinted.map((name) => [name, null])),
  })),
});

function labelOf(request: Request): Label {
  const text = request.headers.get(label);
  return text ? (JSON.parse(text) as Label) : {};
}

/** A server with made-up AI. "keys" gives the answers of all made-up bills. */
export function standIn(keys: () => Promise<Key[]>): Server {
  const ai: PageReader = {
    tag: "made-up",
    async read(asked, request) {
      const label = labelOf(request);
      const { file, page = 1, half, parts } = label;
      const key = (await keys()).find(({ files }) => files.includes(file!));
      const all = label.misreads ?? [];
      if (!key) {
        // A mistake planned for a file that nobody knows would look like an AI that cannot read it.
        if (all.some((one) => !one.file || one.file === file))
          throw new MistakeOfTest(`${file} is not known`);
        throw new Refusal("UNREADABLE");
      }
      const misreads = all.filter(
        (one) => !one.file || key.files.includes(one.file),
      );
      const number = key.files.length > 1 ? key.files.indexOf(file!) + 1 : page;
      for (const one of misreads) {
        const isPage = one.page >= 1 && one.page <= key.pages;
        const why = whyNothing(one, isPage ? toPage(key, one.page) : null, key);
        if (why) throw new MistakeOfTest(`${JSON.stringify(one)}: ${why}`);
      }
      const found = asPrinted(
        withMisreads(
          toPage(key, number),
          misreads.filter((one) => one.page === number),
          asked.look,
        ),
        key,
      );
      if (asked.kind === "text")
        return { ...found, pdfCheck: label.pointsWrong ? "failed" : "passed" };
      if (asked.look === "check" || asked.look === "again")
        return cutOut(found, asked.want, parts);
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
    secondReader: (request) => labelOf(request).secondReader ?? "same",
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
