import { vi } from "vitest";
import {
  statusOf,
  type BillRecord,
  type PageRecord,
  type PageText,
  type ReadPage,
  type ReadRow,
} from "@bill-check/core";
import { items } from "@bill-check/core/items";
import {
  aiPage,
  madeUpPhone,
  pageWithRows,
  type Plan,
} from "../readers/made-up-phone";
import type { Now } from "../readers/run-bill";
import { createReading, type ReadingView } from "./reading";
import type { BillFile } from "./vault";
import { createWork } from "./work";

// A bill that is read on a made-up phone, with the clock of the test, for reading.test.ts and looks.test.ts.

export const seconds = (count: number) => count * 1000;
export const minutes = (count: number) => seconds(count * 60);

/** Lets the time pass until the job has ended. Nothing really waits. */
export async function finish<T>(job: Promise<T>): Promise<T> {
  let over = false;
  const end = () => void (over = true);
  job.then(end, end);
  for (let i = 0; !over; i++) {
    if (i > 5000) throw new Error("it never ends");
    await vi.advanceTimersByTimeAsync(1000);
  }
  return job;
}

/** What the phone has kept, so that a reload can bring it back. */
export type Kept = { bill: BillRecord | null; pages: PageRecord[] };

/** A bill of these files: "photo", or a PDF such as "pdf of 3". Each file gets its place, from 1. */
export function open(
  names: string[],
  changes: Partial<Plan> = {},
  kept?: Kept,
  getItems = async () => items,
) {
  const made = madeUpPhone(changes);
  const files = names.map((name, i): BillFile => ({
    place: i + 1,
    name: `${name} ${i + 1}`,
    type: name.startsWith("pdf") ? "application/pdf" : "image/webp",
    pages: Number(/of (\d+)/.exec(name)?.[1] ?? 1),
    password: name.includes("password"),
    small: null,
  }));
  let view: ReadingView | null = null;
  let saves = 0;
  let last = Date.now();
  const store: Kept = kept ?? { bill: null, pages: [] };
  const shown: Now[] = [];
  const asked: [string, boolean][] = [];
  const answers: (string | null)[] = [];
  /** Reading stops at this save, as if the tab was closed there. */
  let closeAt = Infinity;
  const work = createWork(() => void (last = Date.now()));
  const save = async (keep: () => void) => {
    keep();
    if (++saves === closeAt) work.stop();
  };
  const vault = {
    original: async (place: number) =>
      new TextEncoder().encode(files[place - 1]!.name),
  };
  const reading = createReading({
    vault: { original: (place: number) => vault.original(place) } as never,
    phone: made.phone,
    work,
    files: () => files,
    view: () => view,
    show(changes) {
      view = { ...view!, ...changes };
      if (changes.now) shown.push(changes.now);
    },
    keepPage: (page) =>
      save(() => {
        const others = store.pages.filter(
          ({ file, at }) => file !== page.file || at !== page.at,
        );
        store.pages = [...others, structuredClone(page)];
      }),
    keepBill: (bill) => save(() => (store.bill = structuredClone(bill))),
    ask: async (name, wrong) => {
      asked.push([name, wrong]);
      return answers.shift() ?? null;
    },
    items: getItems,
    opened: () => {},
  });
  /** "Read my bill", or carrying on after a reload. It does not let the time pass. */
  const start = async () => {
    view ??= store.bill
      ? await reading.comeBack(store.bill, store.pages)
      : await reading.begin();
    store.bill ??= view.bill; // the check does this when it opens the reading screen
    return reading.run();
  };
  return {
    ...made,
    vault,
    reading,
    start,
    work,
    store,
    shown,
    asked,
    answers,
    files,
    view: () => view!,
    /** Reads until the end, or until this save. */
    read(until = Infinity) {
      closeAt = until;
      return finish(start());
    },
    /** Has the doubtful parts looked at again, as the check does after it shows the first look. */
    look(until = Infinity) {
      closeAt = until;
      return finish(reading.run(undefined, "looks"));
    },
    change: (bill: Partial<BillRecord>) =>
      (view = { ...view!, bill: { ...view!.bill, ...bill } }),
    saves: () => saves,
    idleFor: () => Date.now() - last,
    /** What became of each page. */
    results: () =>
      view!.pages.map((page, i) => statusOf(view!.bill, page, i + 1)),
    page: (number: number) => view!.pages[number - 1]!,
    /** The routes that were called, and for which page. */
    asks: () =>
      made.log
        .filter((line) => line.startsWith("send"))
        .map((line) => line.slice(5)),
  };
}

export const read = async (...what: Parameters<typeof open>) => {
  const bill = open(...what);
  await bill.read();
  return bill;
};
export const photos = (count: number) => Array<string>(count).fill("photo");
export const crash = () => "crash" as const;
/** A photo without row 2. */
export const withoutRow2 = () => {
  const page = pageWithRows(1, 3);
  const { top } = page.words.find(({ text }) => text === "2.00")!;
  return { ...page, words: page.words.filter((word) => word.top !== top + 2) };
};
export const noColumns = () => ({ words: [], shape: 0.7 });

/** The page as a reader sees it that misreads the amounts of these rows. */
export function misread(page: PageText, ...rows: number[]): PageText {
  const tops = rows.map(
    (row) =>
      page.words.find(({ text, left }) => left < 6 && text === String(row))!
        .top,
  );
  return {
    ...page,
    words: page.words.map((word) =>
      tops.includes(word.top) && word.right > 90
        ? { ...word, text: `9${word.text}` }
        : word,
    ),
  };
}

/** The second reader has these rows of a page of "count" rows wrong. */
export const withDoubts =
  (count: number, ...rows: number[]): Plan["sees"] =>
  (reader) =>
    reader === "tesseract"
      ? misread(pageWithRows(1, count), ...rows)
      : pageWithRows(1, count);

/** The rows of a cut-out, as AI gives them. */
export const part = (
  from: number,
  to: number,
  change: Partial<ReadRow> = {},
) => {
  const page = aiPage(from, to) as ReadPage;
  return {
    ...page,
    rows: page.rows.map((row) => ({ ...row, section: null, ...change })),
  };
};
export const ofAi = (page: unknown) => ({
  page,
  ai: { slot: "first", tag: "a" },
});

export type Reply = ReturnType<Plan["replies"]>;
/** What the server says to each request to read, one after the other. The last one goes on. */
export const says =
  (
    answers: Reply[],
    allowance: { extraLooks?: number; secondReader?: "same" | "other" } = {},
  ): Plan["replies"] =>
  ({ route, body }) => {
    if (route === "sessions") return { token: "t1", expiresAt: "" };
    if (route === "allowance")
      return {
        pages: body.totalPages,
        extraLooks: 2 * (body.totalPages as number),
        secondReader: "same",
        ...allowance,
      };
    return answers.length > 1 ? answers.shift()! : answers[0]!;
  };
