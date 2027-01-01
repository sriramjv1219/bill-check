import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

// The made-up bills in test-bills/, for tests. The pictures and PDFs are not in Git, so they have to be made first.

/** The top of the repository. Found from where the tests run, because Playwright cannot say where this file is. */
export const repository = (() => {
  let folder = process.cwd();
  while (!existsSync(join(folder, "test-bills", "generate.py")))
    folder = dirname(folder);
  return folder;
})();
const folder = join(repository, "test-bills");

export type AnswerLine = {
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
  /** In % of the height of the page or photo. A turned photo has none. */
  top?: number;
  bottom?: number;
};

export type Answers = {
  bill: string;
  kind: "pdf" | "good-photo" | "poor-photo";
  files: string[];
  pages: number;
  header: {
    hospital: string;
    admitted: string;
    discharged: string;
    nights: number;
    mrp_printed: boolean;
  };
  lines: AnswerLine[];
  subtotals: Record<string, number>;
  totals: Record<string, number> & {
    receipts?: { no: string; date: string; amount: number }[];
  };
  /** Rows in another language: a line with this number comes just before. */
  unread?: { after: number; page: number; text: string; amount: number }[];
  /** The points that the checks must give. A line by its number, a total by its name. */
  expected_findings?: {
    check: string;
    line?: number | null;
    where?: string;
    class?: string;
  }[];
  /** Checks that have to be listed as not run, such as "CAL-04" or "CAL-07 balance". */
  expected_not_run?: string[];
  /** Lines that have to be listed as not checked. */
  unchecked_lines?: { check: string; line: number; reason: string }[];
  /** Checks that are right whether they give a point or not. */
  may_also_flag?: string[];
};

const keyFolders = {
  "60": "answers",
  more: "more-answers",
  checks: "checks-answers",
  photos: "photo-answers",
  pages: "page-answers",
};

/** What the paper of some bills does not show, although their key has it. */
const notPrinted: Record<string, string[] | string> = JSON.parse(
  readFileSync(join(folder, "not-printed.json"), "utf8"),
);
export const isPrinted = ({ bill }: Answers, field: string) =>
  !notPrinted[bill]?.includes(field);

/** What each bill holds. "60" are the first bills, "more" the harder ones, "checks" those for the checks, and "photos" more photos, and "pages" those for the page problems of F4. */
export function answers(set: keyof typeof keyFolders = "60"): Answers[] {
  const keys = join(folder, keyFolders[set]);
  return readdirSync(keys)
    .sort()
    .map((name) => JSON.parse(readFileSync(join(keys, name), "utf8")));
}

export const answer = (name: string) =>
  [
    ...answers("60"),
    ...answers("more"),
    ...answers("photos"),
    ...answers("pages"),
  ].find(({ bill }) => bill === name)!;

/** Where a made-up file is. Fails with the command to run if the bills have not been made. */
export function billPath(name: string) {
  for (const set of ["bills", "more", "checks", "photos", "pages"]) {
    const path = join(folder, set, name);
    if (existsSync(path)) return path;
  }
  throw new Error(
    `The made-up bill ${name} is missing. Make the bills with: npm run test-bills`,
  );
}

export const billBytes = (name: string) =>
  new Uint8Array(readFileSync(billPath(name)));
