import {
  judge,
  isTrusted,
  ladderSettings,
  runChecks,
  settings,
  type BillRecord,
  type Finding,
  type PageRecord,
  type Look,
  type PageText,
  type ReadPage,
  type ReadRow,
  type TotalName,
} from "@bill-check/core";
import { openQuestion, replyTo } from "@bill-check/core/pages";
import { items } from "@bill-check/core/items";
import { cutOut, toPage } from "@bill-check/server/stand-in";
import { open } from "@/lib/check/made-up-reading";
import { answers, type Answers } from "@/lib/test-tools/bills";
import { billOfKey } from "@/lib/test-tools/check-bills";
import {
  match,
  photoKeys,
  readPhotos,
  styleOf,
  votesOf,
  wanted,
} from "@/lib/test-tools/photo-bills";

// S54.4: the simulation of the design, through the app's own code: the loop that reads a bill, nextReading, nextStep,
// what is trusted, and the checks. AI is made up. Its misreads follow design-tests/simulate.py: 65% are a wrong figure,
// 10% a point in another place, 10% a date, 10% a letter of a name, 5% MRP and rate swapped, a tenth of the bad rows is
// lost and a twentieth is given twice. Every misread is invented, so this tests the rules, not a real AI.

export type Setup = {
  route: "device_first" | "ai_first";
  /** One AI for every look, or a second one for the second look. */
  ai: "one" | "two";
  /** The share of lines that AI reads right. */
  right: number;
  /** How often a misread comes back: when the same AI looks again (one), or when the other AI looks (two). */
  repeat: number;
  /** F5 Q12: answered by the founder on 30 December 2026. How often the first of two AIs repeats its own misread. */
  own?: number;
  /** How often AI repeats what a reader of the phone has wrong, as if the photo misled both. */
  withPhone?: number;
  /** A page was left out. The family does not have it. */
  missing?: boolean;
  /**
   * F4: what the family says to "Is every page here?". "No, let me add a page" is not here: with the page added it is
   * the bill with all its pages. Without an answer it is "I am not sure".
   */
  everyPage?: "yes" | "not_sure";
  /** Whether "Likely error" is allowed on photos. In the app it is not, until the photo test is passed. */
  likely?: boolean;
  seeds: number;
  /** Only every so many bills, to spread the work. */
  part?: { of: number; at: number };
};

/** The same numbers for the same seed, on every computer. */
export function numbersFrom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Random = ReturnType<typeof numbersFrom>;
const pick = <T>(r: Random, from: readonly T[]): T =>
  from[Math.floor(r() * from.length)]!;

/** One wrong digit, and now and then a lost, a doubled or two wrong ones. The point stays before the last two. */
export function wrongDigits(text: string, r: Random): string {
  const hasPoint = text.includes(".");
  const digits = [...text.replace(/\D/g, "")];
  const at = Math.floor(r() * digits.length);
  const change = (i: number) =>
    (digits[i] = pick(
      r,
      [..."123456789"].filter((one) => one !== digits[i]),
    ));
  if (r() < 0.3 && digits.length > 2) {
    const kind = r();
    const first = Math.min(at, digits.length - 2);
    if (kind < 0.35) digits.splice(first, 1);
    else if (kind < 0.5) digits.splice(first, 0, digits[first]!);
    else {
      change(first);
      change(first + 1);
    }
  } else change(at);
  const plain = digits.join("").padStart(3, "0");
  const value = hasPoint
    ? `${Number(plain.slice(0, -2))}.${plain.slice(-2)}`
    : String(Number(digits.join("")));
  return text.startsWith("-") ? `-${value}` : value;
}
const wrongDay = (date: string, r: Random) => {
  const days = Array.from({ length: 28 }, (_, i) => i + 1);
  const day = pick(
    r,
    days.filter((day) => day !== Number(date.slice(-2))),
  );
  return `${date.slice(0, -2)}${String(day).padStart(2, "0")}`;
};
const shifted = (text: string, r: Random) => {
  const value = Number(text);
  return (r() < 0.5 ? value * 10 : Math.max(0.01, value / 10)).toFixed(2);
};

function misreadRow(row: ReadRow, r: Random): ReadRow {
  const kind = r();
  if (kind < 0.65) {
    const names = (["qty", "rate", "amount", "mrp"] as const).filter((name) =>
      Number(row[name] ?? 0),
    );
    const name = pick(r, names);
    return { ...row, [name]: wrongDigits(row[name]!, r) };
  }
  if (kind < 0.75) {
    const name = pick(r, ["rate", "amount"] as const);
    return { ...row, [name]: shifted(row[name]!, r) };
  }
  if (kind < 0.85) {
    const name = pick(r, ["from", "to"] as const);
    return row[name] ? { ...row, [name]: wrongDay(row[name], r) } : row;
  }
  if (kind < 0.95) {
    const at = Math.floor(r() * row.text.length);
    return {
      ...row,
      text: `${row.text.slice(0, at)}x${row.text.slice(at + 1)}`,
    };
  }
  return row.mrp ? { ...row, rate: row.mrp, mrp: row.rate } : row;
}

/** What one row became in a look: lost, once or twice. */
type Rows = ReadRow[];
const isWrong = (rows: Rows, row: ReadRow) =>
  rows.length !== 1 || JSON.stringify(rows[0]) !== JSON.stringify(row);

function readRow(row: ReadRow, p: number, r: Random): Rows {
  const chance = r();
  if (chance < p * 0.1) return [];
  if (chance < p * 0.95) return [misreadRow(row, r)];
  return chance < p ? [row, { ...row }] : [row];
}

type Value = string | null;
/** What each AI said last, by row and by total, so that a mistake can come back. */
type Memory = { rows: Map<number, Rows>; values: Map<string, Value> };
const nothingYet = (): Memory => ({ rows: new Map(), values: new Map() });

/** One made-up AI, or two, for one page. */
function aiFor(
  key: Answers,
  { ai, right, repeat, own = 0.6 }: Setup,
  r: Random,
  /** What a reader of the phone has wrong, by row. */
  phoneHas: (page: number, serial: number) => Partial<ReadRow> | null,
) {
  const p = 1 - right;
  const memory = [nothingYet(), nothingYet()] as const;
  return (
    number: number,
    look: Look,
    want: "rows" | "totals" | "dates" | undefined,
    parts: { top: number; bottom: number }[] | undefined,
  ): ReadPage => {
    const truth = toPage(key as never, number);
    const who = ai === "two" && look === "check" ? 1 : 0;
    const [mine, theirs] = [memory[who], memory[1 - who]!];
    const again = ai === "one" ? repeat : own;
    const before = <T>(
      of: (from: Memory) => T | undefined,
      isBad: (value: T) => boolean,
    ): T | undefined => {
      const [first, second] = [of(mine), of(theirs)];
      if (first !== undefined && isBad(first))
        return r() < again ? first : undefined;
      if (ai === "two" && second !== undefined && isBad(second))
        return r() < repeat ? second : undefined;
      return undefined;
    };
    const value = (
      name: string,
      true_: string,
      wrong: (text: string) => string,
    ) => {
      const place = `${number} ${name}`;
      const read =
        before(
          (from) => from.values.get(place),
          (value) => value !== true_,
        ) ?? (r() < p ? wrong(true_) : true_);
      mine.values.set(place, read);
      return read!;
    };
    const page: ReadPage = {
      ...truth,
      // "Is every page here?": nobody is sure.
      printedPage: null,
      printedPages: null,
    };
    const shown = want ? cutOut(page, want, parts) : page;
    const amount = (text: string) => wrongDigits(text, r);
    const rows = shown.rows.flatMap((row) => {
      const plain = { ...row, section: null, top: null, bottom: null };
      const fromPhone = phoneHas(number, row.serial!);
      const read =
        before(
          (from) => from.rows.get(row.serial!),
          (rows) => isWrong(rows, plain),
        ) ?? (fromPhone ? [{ ...plain, ...fromPhone }] : readRow(plain, p, r));
      mine.rows.set(row.serial!, read);
      return read.map((one) => ({
        ...one,
        section: row.section,
        top: row.top,
        bottom: row.bottom,
      }));
    });
    // A heading that is missed: its rows join the section above.
    if (!want)
      for (const section of new Set(rows.map((row) => row.section)))
        if (r() < p) {
          const at = rows.findIndex((row) => row.section === section);
          const above = rows[at - 1]?.section;
          if (above)
            for (const row of rows)
              if (row.section === section) row.section = above;
        }
    const { header } = shown;
    const day = (date: string) => wrongDay(date, r);
    return {
      ...shown,
      rows,
      header: header && {
        ...header,
        admitted: header.admitted && value("admitted", header.admitted, day),
        discharged:
          header.discharged && value("discharged", header.discharged, day),
      },
      subtotals: shown.subtotals.map((one) => ({
        ...one,
        amount: value(`of ${one.section}`, one.amount, amount),
      })),
      totals: Object.fromEntries(
        Object.entries(shown.totals).map(([name, text]) => [
          name as TotalName,
          Number(text) ? value(name, text, amount) : text,
        ]),
      ),
      receipts: shown.receipts.map((one) => ({
        ...one,
        amount: value(`receipt ${one.ref}`, one.amount, amount),
      })),
    };
  };
}

/** How often each reader of the phone has a figure wrong or misses it, for good and poor photos, as it was measured. */
export type Mistakes = Record<
  string,
  Record<"paddle" | "tesseract", [wrong: number, empty: number]>
>;

/** Of quantity, rate, amount and MRP together, on the 30 photo bills. */
export function measuredMistakes(): Mistakes {
  const counts: Record<string, Record<string, [number, number, number]>> = {};
  for (const page of photos.values()) {
    const style = (counts[styleOf(page.key)] ??= {
      paddle: [0, 0, 0],
      tesseract: [0, 0, 0],
    });
    for (const [line, row] of match(page))
      for (const name of ["qty", "rate", "amount", "mrp"] as const) {
        const want = wanted(line)[name];
        if (want === null || (!page.key.header.mrp_printed && name === "mrp"))
          continue;
        for (const [reader, count] of Object.entries(style)) {
          const value =
            row &&
            votesOf(row, name).find((vote) => vote.reader === reader)?.value;
          count[2]++;
          if (value === null || value === undefined) count[1]++;
          else if (value !== want) count[0]++;
        }
      }
  }
  return Object.fromEntries(
    Object.entries(counts).map(([style, readers]) => [
      style,
      Object.fromEntries(
        Object.entries(readers).map(([reader, [wrong, empty, all]]) => [
          reader,
          [wrong / all, empty / all],
        ]),
      ),
    ]),
  ) as Mistakes;
}

const isFigure = (text: string) => /^[\d,]*\d(\.\d\d)?$/.test(text);
/** The line with "Page 2 of 6" is taken out: nobody is sure that every page is here. */
function withoutPageNumber(page: PageText): PageText {
  const named = page.words.filter(({ text }) => /^page\b/i.test(text));
  return {
    ...page,
    words: page.words.filter(
      ({ top, left }) =>
        !named.some(
          (one) => Math.abs(one.top - top) < 0.6 && left >= one.left - 0.1,
        ),
    ),
  };
}
/** The mistakes of a reader come once more, at other places, so that each run of a bill is another photo of it. */
const withMistakes = (
  page: PageText,
  [wrong, empty]: [number, number],
  r: Random,
): PageText => ({
  ...page,
  words: page.words.flatMap((word) => {
    if (!isFigure(word.text)) return [word];
    const chance = r();
    if (chance < empty) return [];
    return chance < empty + wrong
      ? [{ ...word, text: wrongDigits(word.text.replaceAll(",", ""), r) }]
      : [word];
  }),
});

export type Tally = {
  bills: number;
  correct: number;
  right: { likely: number; worth: number };
  wrong: { likely: number; worth: number };
  /** Correct bills with a wrong "Likely error", and all bills with any wrong point. */
  alarmed: number;
  anyWrong: number;
  real: number;
  found: number;
  named: number;
  looks: number;
  pages: number;
  /** Figures of a line that are trusted and wrong, of all that are trusted. */
  trusted: number;
  trustedWrong: number;
  /** F4: bills that were asked about a missing page, about every page, and about anything else. */
  asked: { missing: number; everyPage: number; other: number };
};
export const emptyTally = (): Tally => ({
  bills: 0,
  correct: 0,
  right: { likely: 0, worth: 0 },
  wrong: { likely: 0, worth: 0 },
  alarmed: 0,
  anyWrong: 0,
  real: 0,
  found: 0,
  named: 0,
  looks: 0,
  pages: 0,
  trusted: 0,
  trustedWrong: 0,
  asked: { missing: 0, everyPage: 0, other: 0 },
});
export function add(a: Tally, b: Tally): Tally {
  const sum = (x: unknown, y: unknown): unknown =>
    typeof x === "number"
      ? x + (y as number)
      : Object.fromEntries(
          Object.entries(x as object).map(([name, value]) => [
            name,
            sum(value, (y as Record<string, unknown>)[name]),
          ]),
        );
  return sum(a, b) as Tally;
}

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0xff, 0xd9]);
const photos = new Map(readPhotos("60").map((page) => [page.file, page]));

/** What a point is about: its check, and the lines by their printed numbers or the total by its name. */
const aboutOf = (
  { checkId, key, lineIds }: Finding,
  numberOf: (id: string) => number | null,
) =>
  lineIds.length && !["CAL-02", "CAL-03"].includes(checkId)
    ? lineIds.map((id) => `${checkId} ${numberOf(id)}`)
    : [key.toLowerCase()];

async function runOne(
  key: Answers,
  setup: Setup,
  seed: number,
  mistakes: Mistakes,
): Promise<Tally> {
  const r = numbersFrom(seed * 1009 + Number(key.bill.slice(-3)));
  const numbers = Array.from({ length: key.pages }, (_, i) => i + 1);
  // Never the last page, as in the design's simulation.
  if (setup.missing && key.pages > 1)
    numbers.splice(Math.floor(r() * (key.pages - 1)), 1);
  const rates = mistakes[styleOf(key)]!;
  const seen = new Map(
    setup.route === "ai_first"
      ? []
      : numbers.map((number) => {
          const { seen } = photos.get(key.files[number - 1]!)!;
          return [
            number,
            {
              ink: seen.ink,
              paddle: withMistakes(
                withoutPageNumber(seen.paddle),
                rates.paddle,
                r,
              ),
              tesseract: withMistakes(
                withoutPageNumber(seen.tesseract),
                rates.tesseract,
                r,
              ),
            },
          ];
        }),
  );
  const bill = open(
    numbers.map((number) => `photo ${number} of the bill`),
    {
      sees: (reader, picture) => {
        const number = Number(/^photo (\d+)/.exec(picture)![1]);
        const { ink, ...page } = seen.get(number)!;
        return { ...page[reader], ink };
      },
    },
  );
  bill.phone.toSend = async () => jpeg;
  bill.phone.cutOut = async () => jpeg;
  /** The wrong figures of the phone's readers, once the page is read. */
  const phoneHas = (number: number, serial: number) => {
    if (!setup.withPhone) return null;
    const rows = bill.view().pages[numbers.indexOf(number)]?.photo?.rows;
    const row = rows?.find((row) => row.serial === serial);
    const line = key.lines.find(({ no }) => no === serial)!;
    if (!row) return null;
    const names = {
      qty: line.qty * 1000,
      rate: line.rate,
      amount: line.amount,
    };
    for (const [name, printed] of Object.entries(names)) {
      const wrong = row.numbers[name as "qty"]?.find(
        ({ value }) => typeof value === "number" && value !== printed,
      );
      if (wrong && r() < setup.withPhone)
        return {
          [name]:
            name === "qty"
              ? String(Number(wrong.value) / 1000)
              : (Number(wrong.value) / 100).toFixed(2),
        };
    }
    return null;
  };
  const read = aiFor(key, setup, r, phoneHas);
  let looks = 0;
  bill.phone.send = (async (
    route: string,
    body: { totalPages: number; look: Look; want?: "rows" },
    _: unknown,
    __: unknown,
    about: { file: number; parts?: { top: number; bottom: number }[] },
  ) => {
    if (route === "sessions")
      return Response.json({ token: "t", expiresAt: "" });
    if (route === "allowance") {
      // One page in ten is taken again, which uses up an extra look.
      const again = numbers.filter(() => r() < 0.1).length;
      return Response.json({
        pages: body.totalPages,
        extraLooks: Math.max(0, 2 * body.totalPages - again),
        secondReader: setup.ai === "two" ? "other" : "same",
      });
    }
    looks++;
    const page = read(
      numbers[about.file - 1]!,
      body.look,
      body.want,
      about.parts,
    );
    return Response.json({ page, ai: { slot: "first", tag: "simulated" } });
  }) as never;
  if ((await bill.start()) !== "done") throw new Error("not read");
  await bill.reading.run(undefined, "looks");

  const { bill: read_, pages } = bill.view();
  const { record, asked } = answered(read_, pages, setup);
  const judged = judge(record, pages, items)!;
  const full = billOfKey(key);
  const have = new Set(numbers);
  const isHere = ({ page }: { page: number }) => have.has(page);
  const lineOf = new Map(full.lines.map((line) => [line.id, line]));
  const real = runChecks(full).findings;
  const truth = new Set(
    real.flatMap((one) => aboutOf(one, (id) => lineOf.get(id)?.serial ?? null)),
  );
  const own = new Map(judged.checkBill.lines.map((line) => [line.id, line]));
  const serialOf = (id: string) => own.get(id)?.serial ?? null;
  const tally = { ...emptyTally(), asked };
  const shown = new Set<string>();
  for (const finding of judged.findings) {
    const about = aboutOf(finding, serialOf);
    const isRight = about.some((one) => truth.has(one));
    const kind = finding.class === "likely_error" ? "likely" : "worth";
    tally[isRight ? "right" : "wrong"][kind]++;
    if (isRight) for (const one of about) shown.add(one);
  }
  const wanted = real.filter(
    ({ lineIds, checkId }) =>
      ["CAL-02", "CAL-03"].includes(checkId) ||
      !lineIds.length ||
      lineIds.some((id) => isHere(lineOf.get(id)!)),
  );
  const listed = new Set(judged.unconfirmed.map(({ checkId }) => checkId));
  const isFound = (one: Finding) =>
    aboutOf(one, (id) => lineOf.get(id)?.serial ?? null).some((about) =>
      shown.has(about),
    );
  const printed = new Map(key.lines.map((line) => [line.no, line]));
  for (const row of judged.seen!.flatMap(({ rows }) => rows)) {
    const line = row.serial === null ? null : printed.get(row.serial);
    if (!line) continue;
    const want = { qty: line.qty * 1000, rate: line.rate, amount: line.amount };
    for (const name of ["qty", "rate", "amount"] as const) {
      const figure = row.figures[name];
      if (!isTrusted(figure)) continue;
      tally.trusted++;
      if (figure!.value !== want[name]) tally.trustedWrong++;
    }
  }
  const isCorrect = !key.expected_findings?.length;
  const { likely, worth } = tally.wrong;
  return {
    ...tally,
    bills: 1,
    correct: Number(isCorrect),
    alarmed: Number(isCorrect && likely > 0),
    anyWrong: Number(likely + worth > 0),
    real: wanted.length,
    found: wanted.filter(isFound).length,
    named: wanted.filter((one) => !isFound(one) && listed.has(one.checkId))
      .length,
    looks,
    pages: numbers.length,
  };
}

/** The bill after the questions about its pages, as a family without the missing page answers them. */
function answered(bill: BillRecord, pages: PageRecord[], setup: Setup) {
  const asked = { missing: 0, everyPage: 0, other: 0 };
  let record = bill;
  for (;;) {
    const question = openQuestion(record, pages, items);
    if (!question) break;
    const reply =
      question.ask === "missing"
        ? ({ ask: "missing" } as const)
        : question.ask === "every_page"
          ? ({
              ask: "every_page",
              answer: setup.everyPage ?? "not_sure",
            } as const)
          : null;
    asked[
      question.ask === "missing"
        ? "missing"
        : question.ask === "every_page"
          ? "everyPage"
          : "other"
    ] = 1;
    if (!reply) break;
    record = {
      ...record,
      ...replyTo(record, pages, items, question, reply).bill,
    };
  }
  return { record, asked };
}

/** On the phone's route only the photo bills, whose photos were read. With AI first all 60, as if each was photos. */
export const billsFor = (route: Setup["route"]) =>
  route === "ai_first" ? answers("60") : photoKeys("60");

export async function simulate(
  setup: Setup,
  mistakes: Mistakes,
): Promise<Tally> {
  const changed = settings as { photoTestPassed: boolean };
  const route = ladderSettings as { route: Setup["route"] };
  const before = [changed.photoTestPassed, route.route] as const;
  changed.photoTestPassed = setup.likely ?? true;
  route.route = setup.route;
  try {
    let all = emptyTally();
    const { of, at } = setup.part ?? { of: 1, at: 0 };
    let n = 0;
    for (let seed = 0; seed < setup.seeds; seed++)
      for (const key of billsFor(setup.route))
        if (n++ % of === at)
          all = add(all, await runOne(key, setup, seed, mistakes));
    return all;
  } finally {
    [changed.photoTestPassed, route.route] = before;
  }
}
