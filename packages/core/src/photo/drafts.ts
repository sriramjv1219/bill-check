import { alike } from "../device-reading/columns";
import { isForeign, shown } from "../device-reading/compare";
import { timeUnitOf, toMoney, toQuantity } from "../device-reading/figures";
import { isSection, simple } from "../device-reading/labels";
import type { PhotoReading } from "../device-reading/read-photo";
import type {
  FigureField,
  IsoDate,
  Reader,
  ReadRow,
  Vote,
  VotedRow,
  VotedTotal,
} from "../schema";
import { figureOf, isSameRow, letters, matchRows } from "./match-ai";
import type { AiReading, Figure, Gap, SeenRow, SeenTotal } from "./types";
import { exact, isSeenEmpty, resolve, voices } from "./votes";

// Puts what AI saw beside what the readers of the phone saw: rows and totals, each with a vote of every reading.
// Nothing is decided here. That is resolve().

/** A row while votes are still added to it. */
type Draft = Omit<
  SeenRow,
  "section" | "text" | "from" | "to" | "figures" | "exact" | "serialTwice"
> & {
  sections: Vote<string>[];
  names: Vote<string>[];
  from: Vote<IsoDate>[];
  to: Vote<IsoDate>[];
  numbers: Partial<Record<FigureField, Vote<number | string>[]>>;
  /** The row number as each reading has it. */
  serials: Vote<number>[];
  /** Only the readers of the phone saw it, and it is in a language that they cannot read. */
  foreign: boolean;
};

const fields = ["qty", "rate", "mrp", "discount", "tax", "amount"] as const;

/** A percentage without the zeros at its end. */
export const percentKey = (text: string) => {
  const number = /^\s*(\d+(?:\.\d+)?)\s*%?\s*$/.exec(text)?.[1];
  return number === undefined ? text : `${Number(number)}%`;
};

const digits = (text: string) => text.replace(/\D/g, "");
const isKnownHeading = (name: string) => isSection(name, [], false);
/** Two letters that a reader takes for one: "Roorn" is "Room". */
const withoutPairs = (word: string) =>
  word.replaceAll("rn", "m").replaceAll("cl", "d").replaceAll("vv", "w");
/** Such as "Radiology" and "Cardiology", or "OT Charges" and "CT Charges": a word of its own, not a wrong letter. */
function areTwoWords(a: string, b: string): boolean {
  const [one, other] = [a, b].map((text) => simple(text).split(" "));
  if (one!.length !== other!.length) return false;
  return one!.some((word, i) => {
    const second = other![i]!;
    if (Math.min(word.length, second.length) <= 3) return word !== second;
    // In a short word, one wrong letter is a large part of it: "Roon" is "Room".
    const longest = Math.max(word.length, second.length);
    const least = longest <= 6 ? 1 - 1 / longest : 0.85;
    return alike(withoutPairs(word), withoutPairs(second)) < least;
  });
}

/**
 * Two readings of one heading. In a longer one a letter can be wrong. "Ward 1" is not "Ward 2", "Ward A" is not "Ward B",
 * and two headings that differ in a whole word are two.
 */
export function isSameHeading(a: string, b: string): boolean {
  if (letters(a) === letters(b)) return true;
  return (
    digits(a) === digits(b) &&
    Math.min(letters(a).length, letters(b).length) >= 6 &&
    !areTwoWords(a, b) &&
    alike(letters(a), letters(b)) >= 0.8
  );
}

/** What the readings say of the heading above a row. One that we know is written right. */
export function headingOf(votes: Vote<string>[]): Figure<string> {
  const names = votes.flatMap(({ value }) => value ?? []);
  const known = names.filter(isKnownHeading);
  const one = (value: string | null) =>
    value === null
      ? null
      : ([...known, ...names].find((name) => isSameHeading(name, value)) ??
        value);
  return resolve(
    votes.map(({ reader, value }) => ({ reader, value: one(value) })),
    simple,
  );
}

/** The names agree if their letters and digits do. The second reader separates words better. */
export function nameOf(votes: Vote<string>[]): Figure<string> {
  const found = resolve(votes, letters);
  const second = votes.find(({ reader }) => reader === "tesseract")?.value;
  return found.trust === "read_twice" &&
    second &&
    letters(second) === letters(found.value!)
    ? { ...found, value: second }
    : found;
}

/** The readers of the phone that finished this page. */
const ranOn = ({ headers }: PhotoReading): Reader[] =>
  headers.map(({ reader }) => reader);

function fromPhone(
  row: VotedRow,
  at: number,
  page: number,
  ran: Reader[],
  isKnown: (name: string) => boolean,
): Draft {
  const readers = row.text.map(({ reader }) => reader);
  return {
    id: `${page}.p${at}`,
    page,
    readers,
    lackedBy: ran.filter((reader) => !readers.includes(reader)),
    // A page that was saved before F5 has only the one that is shown.
    sections:
      row.sections ?? readers.map((reader) => ({ reader, value: row.section })),
    names: row.text,
    from: row.dates.from,
    to: row.dates.to,
    serial: row.serial,
    top: row.top,
    bottom: row.bottom,
    unit: row.unit,
    // Which of the two readers missed the number is not kept, and makes no difference here.
    serials: row.serials.map((value, i) => ({
      reader: i ? "tesseract" : "paddle",
      value,
    })),
    numbers: { ...row.numbers },
    leftOver: row.leftOver,
    foreign:
      isForeign(row) && !row.text.some(({ value }) => value && isKnown(value)),
  };
}

/** Letters that are not Latin, and no word that is. */
export const isRegional = (text: string) =>
  /(?:(?=\p{L})\P{Script=Latin}.*){2}/u.test(text) &&
  !/\p{Script=Latin}{3}/u.test(text);

/** Adds the vote of a reading. One that only looked at a part again fills in what it did not see before. */
const withVote = <T>(votes: Vote<T>[], reader: Reader, value: T | null) => {
  const own = votes.find((vote) => vote.reader === reader);
  if (!own) return [...votes, { reader, value }];
  return own.value === null
    ? votes.map((vote) => (vote === own ? { reader, value } : vote))
    : votes;
};

function withRow(
  draft: Draft,
  row: ReadRow,
  reader: Reader,
  section: string | null,
): Draft {
  const numbers = { ...draft.numbers };
  for (const name of fields)
    if (numbers[name] || row[name])
      numbers[name] = withVote(
        numbers[name] ??
          draft.readers.map((reader) => ({ reader, value: null })),
        reader,
        figureOf(name, row[name]),
      );
  return {
    ...draft,
    numbers,
    readers: draft.readers.includes(reader)
      ? draft.readers
      : [...draft.readers, reader],
    sections: section
      ? withVote(draft.sections, reader, section)
      : draft.sections,
    names: withVote(draft.names, reader, row.text || null),
    from: withVote(draft.from, reader, row.from),
    to: withVote(draft.to, reader, row.to),
    serial: draft.serial ?? row.serial,
    serials:
      row.serial === null
        ? draft.serials
        : [...draft.serials, { reader, value: row.serial }],
    unit:
      // Hours count whoever saw them.
      timeUnitOf(draft.unit) ??
      timeUnitOf(row.unit) ??
      timeUnitOf(row.qty) ??
      draft.unit ??
      row.unit ??
      toQuantity(row.qty)?.unit ??
      null,
    // AI can read what the phone could not. Then it is a row like any other.
    foreign: row.text ? isRegional(row.text) : draft.foreign,
  };
}

/** Places of AI are used only if they run from top to bottom and do not overlap. */
export function hasPlaces(rows: ReadRow[]) {
  let last = 0;
  for (const { top, bottom } of rows) {
    if (top === null || bottom === null) return false;
    if (top < last - 0.05 || bottom <= top || bottom > 100) return false;
    last = bottom;
  }
  return rows.length > 0;
}

/** The headings of AI's rows. On a whole page, a heading goes on until the next one, also from the page before. */
function headingsOf({ page, only }: AiReading, before: string | null) {
  let last = only ? null : before;
  return page.rows.map(({ section }) => (last = section ?? last));
}

/** The list with the rows of one AI reading in it. Those that nobody had yet are put where AI saw them. */
function withAi(
  drafts: Draft[],
  reading: AiReading,
  page: number,
  at: number,
  before: string | null,
  ran: Reader[],
): {
  drafts: Draft[];
  of: (string | null)[];
  edge: string | null;
  gaps: Gap[];
} {
  const { reader, only } = reading;
  const read = reading.page.rows;
  const headings = headingsOf(reading, before);
  const looked = only
    ? drafts.filter(({ id }) => only.ids.includes(id))
    : drafts;
  const foreign = new Set(
    looked.flatMap(({ id, foreign }) => (foreign ? [id] : [])),
  );
  const found = matchRows(looked.map(seen), read, ({ id }) =>
    foreign.has(id),
  ).map((i) => (i === null ? null : looked[i]!.id));
  const mine = new Map(
    found.flatMap((id, i) => (id === null ? [] : [[id, i] as const])),
  );
  let next = drafts.map((draft) => {
    const i = mine.get(draft.id);
    if (i !== undefined) return withRow(draft, read[i]!, reader, headings[i]!);
    return looked.includes(draft)
      ? { ...draft, lackedBy: [...draft.lackedBy, reader] }
      : draft;
  });
  const placed = hasPlaces(read);
  const of = [...found];
  const gaps: Gap[] = [];
  const at0 = drafts.findIndex(({ id }) => id === looked[0]?.id);
  /** What stands above the first row of a cut-out. */
  const edge = only ? (drafts[at0 - 1]?.id ?? null) : null;
  for (const [i, row] of read.entries()) {
    if (found[i] !== null) continue;
    const above = of.slice(0, i).findLast((id) => id !== null) ?? null;
    const below = found.slice(i + 1).find((id) => id !== null) ?? null;
    const where = above ? next.findIndex(({ id }) => id === above) + 1 : 0;
    const after = next[where];
    if (only && (!above || !below || after?.id !== below)) {
      // At the edge of a cut-out, the next row of the page can be half in the picture.
      const next0 = above ? after : drafts[at0 - 1];
      const isNext = !!next0 && isSameRow(seen(next0), row);
      if (isNext) continue;
      // Below the last row of the page it is a row like any other. Elsewhere it has no sure place.
      if (!above || after) {
        gaps.push({ after: above ?? edge, reason: "other" });
        continue;
      }
    }
    // Without a heading in the picture, a row between two of one section is most likely of it.
    const sectionOf = (draft: Draft | undefined) =>
      draft ? headingOf(draft.sections).value : null;
    const around = sectionOf(next[where - 1]);
    const heading =
      headings[i] ??
      (only && around === sectionOf(after ?? next[where - 1]) ? around : null);
    const id = `${page}.${only ? "b" : "a"}${at}.${i}`;
    const draft: Draft = {
      id,
      page,
      readers: [],
      lackedBy: ran,
      sections: [],
      names: [],
      from: [],
      to: [],
      serial: null,
      serials: [],
      top: placed && !only ? row.top : null,
      bottom: placed && !only ? row.bottom : null,
      unit: null,
      numbers: {},
      leftOver: false,
      foreign: false,
    };
    next = next.toSpliced(where, 0, withRow(draft, row, reader, heading));
    of[i] = id;
  }
  return { drafts: next, of, edge, gaps };
}

/** "5%" and "5.00 %" are one figure. */
const figureKey = (value: number | string) =>
  typeof value === "number" ? String(value) : percentKey(value);

/** The draft as a row. What is empty in every reading counts as printed if anything on the page is under that heading. */
const seen = (draft: Draft): SeenRow => {
  const { id, page, readers, lackedBy, serial, top, bottom, unit } = draft;
  return {
    id,
    page,
    exact: false,
    readers,
    lackedBy,
    section: headingOf(draft.sections),
    serial,
    top,
    bottom,
    unit,
    text: nameOf(draft.names),
    from: resolve(draft.from),
    to: resolve(draft.to),
    figures: Object.fromEntries(
      Object.entries(draft.numbers).map(([name, votes]) => [
        name,
        (name === "discount" || name === "tax") && isSeenEmpty(votes)
          ? { value: 0, trust: "read_twice", votes }
          : resolve(votes, figureKey),
      ]),
    ),
    leftOver: draft.leftOver,
    serialTwice:
      voices(
        draft.serials.flatMap(({ reader, value }) =>
          value === serial ? [reader] : [],
        ),
      ) > 1,
  };
};

/** One reader has the quantity, the other missed it, and it fits the rate and amount that both saw. */
function withQuantityOfOne(row: SeenRow): SeenRow {
  const { qty, rate, amount } = row.figures;
  if (
    !qty ||
    qty.trust !== "read_once" ||
    qty.value === null ||
    row.readers.length < 2 ||
    rate?.trust !== "read_twice" ||
    amount?.trust !== "read_twice" ||
    Number(qty.value) * Number(rate.value) !== Number(amount.value) * 1000
  )
    return row;
  return {
    ...row,
    figures: { ...row.figures, qty: { ...qty, trust: "read_twice" } },
  };
}

const isOfAi = ({ readers }: Draft) =>
  readers.every((reader) => reader.startsWith("ai"));

/**
 * Whether AI has the rows that the phone missed here. Two can be missing where it found one: then the row numbers tell.
 * Without numbers, only AI that read the whole page can have seen all of them.
 */
function isFilled(drafts: Draft[], after: string | null): boolean {
  const from = drafts.findIndex(({ id }) => id === after) + 1;
  const count = drafts.slice(from).findIndex((draft) => !isOfAi(draft));
  const found = drafts.slice(from, count < 0 ? undefined : from + count);
  if (!found.length) return false;
  const above = drafts[from - 1]?.serial ?? null;
  const below = count < 0 ? null : drafts[from + count]!.serial;
  return above !== null && below !== null
    ? below - above - 1 === found.length
    : found.every(({ readers }) => readers.includes("ai_1"));
}

/** All rows of a photo page that any reading has, and the places where something is that nobody could read. */
export function rowsOfPhoto(
  photo: PhotoReading | null,
  readings: AiReading[],
  page: number,
  before: string | null,
  cutOff: boolean,
  isKnown: (name: string) => boolean,
): { rows: SeenRow[]; gaps: Gap[]; section: string | null } {
  const ran = photo ? ranOn(photo) : [];
  let drafts = (photo?.rows ?? []).map((row, i) =>
    fromPhone(
      // F4 S59.4: the heading that goes on is the one of the page that now stands before.
      row.carried ? { ...row, section: before, sections: undefined } : row,
      i,
      page,
      ran,
      isKnown,
    ),
  );
  const first = drafts;
  const gaps: Gap[] = [];
  /** Where a cut-out ends in a row without a sure place. AI can have read the whole page since. */
  const edges: Gap[] = [];
  for (const [at, reading] of readings.entries()) {
    if (reading.only && reading.only.want !== "rows") continue;
    const added = withAi(drafts, reading, page, at, before, ran);
    drafts = added.drafts;
    edges.push(...added.gaps);
    for (const { afterRow, reason } of reading.page.unread) {
      // AI gives the place. One that cannot be right is moved to the nearest end, because a missing row is never hidden.
      const place = Math.min(
        Math.max(Math.floor(afterRow), 0),
        added.of.length,
      );
      gaps.push({
        after:
          added.of.slice(0, place).findLast((id) => id !== null) ?? added.edge,
        reason: reason === "language" ? "language" : "other",
      });
    }
  }
  const idBefore = (place: number) =>
    place > 0 ? (first[place - 1]?.id ?? null) : null;
  for (const place of photo?.gaps ?? []) {
    const after = idBefore(place);
    if (!isFilled(drafts, after)) gaps.push({ after, reason: "other" });
  }
  gaps.push(...edges.filter(({ after }) => !isFilled(drafts, after)));
  if (cutOff && drafts.length)
    gaps.push({ after: drafts.at(-1)!.id, reason: "other" });

  const printed = new Set(
    drafts.flatMap(({ numbers }) => Object.keys(numbers) as FigureField[]),
  );
  const rows: SeenRow[] = [];
  const gone = new Map<string, string | null>();
  /** What stands above each line in another language. */
  const foreign: {
    after: string | null;
    place: number;
    byPhone: boolean;
  }[] = [];
  for (const [place, draft] of drafts.entries()) {
    if (draft.foreign) {
      const after = rows.at(-1)?.id ?? null;
      gone.set(draft.id, after);
      foreign.push({
        after,
        place,
        byPhone: !draft.readers.some((reader) => reader.startsWith("ai")),
      });
      continue;
    }
    const numbers = { ...draft.numbers };
    for (const name of printed)
      numbers[name] ??= draft.readers.map((reader) => ({
        reader,
        value: null,
      }));
    rows.push(withQuantityOfOne(seen({ ...draft, numbers })));
  }
  const said = gaps.map(({ after, reason }) => ({
    after: after !== null && gone.has(after) ? gone.get(after)! : after,
    reason,
    place: drafts.findIndex(({ id }) => id === after) + 0.5,
  }));
  // AI can name the same line that only the phone gave as a row.
  const lines = foreign.flatMap(({ after, byPhone }) =>
    byPhone ? [after] : [],
  );
  const isNew = ({ after, reason }: Gap) => {
    const at = reason === "language" ? lines.indexOf(after) : -1;
    if (at >= 0) lines.splice(at, 1);
    return at < 0;
  };
  const last = drafts.at(-1);
  return {
    rows,
    gaps: [
      ...foreign.map(({ after, place }) => ({
        after,
        reason: "language" as const,
        place,
      })),
      ...said.filter(isNew),
    ]
      .sort((a, b) => a.place - b.place)
      .map(({ after, reason }): Gap => ({ after, reason })),
    section:
      photo?.lastHeading ?? (last ? headingOf(last.sections).value : null),
  };
}

type TotalDraft = Omit<SeenTotal, "figure"> & {
  votes: Vote<number>[];
  /** AI has another sum of the parts of a discount, and nobody knows which part is wrong. */
  isDoubted?: boolean;
};

function totalsOfPhone(totals: VotedTotal[], page: number): TotalDraft[] {
  return totals.flatMap((total, i) => {
    const { name, part, of, date, dateTwice, top, bottom, votes, other } =
      total;
    const draft = { page, exact: false, top, bottom };
    const one = {
      ...draft,
      id: `${page}.t${i}`,
      name,
      ...(part && { part }),
      of,
      date,
      ...(dateTwice && { dateTwice }),
    };
    // The readers see two different labels here. Then each of them is a total that one reader saw. Two numbers of one
    // printed receipt are still one payment.
    const isOne = name === "receipt" && other?.name === "receipt";
    return other && !isOne
      ? [
          { ...one, votes: votes.slice(0, 1) },
          { ...draft, id: `${page}.u${i}`, ...other, votes: votes.slice(1) },
        ]
      : [{ ...one, votes, ...(isOne && { alsoOf: other.of }) }];
  });
}

/** The number of a receipt, without the letters and digits that are taken for each other. */
export const sameNumber = (of: string) =>
  of
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .replace(/[OQD]/g, "0")
    .replace(/[IL]/g, "1")
    .replace(/S/g, "5")
    .replace(/B/g, "8")
    .replace(/Z/g, "2");

/** What AI says of the number and the date of a receipt that the phone saw. Two readings with the same settle it. */
function withReceipt(
  one: TotalDraft,
  ref: string,
  date: string | null,
): TotalDraft {
  if (!one.votes.some(({ reader }) => !reader.startsWith("ai"))) return one;
  const { alsoOf, ...rest } = one;
  const number = [one.of, alsoOf].find(
    (of) => !!sameNumber(ref) && sameNumber(of ?? "") === sameNumber(ref),
  );
  return {
    ...(number === undefined ? one : { ...rest, of: number }),
    ...(date && date === one.date && { dateTwice: true as const }),
  };
}

const has = ({ votes }: TotalDraft, value: number) =>
  votes.some((vote) => vote.value === value);

/** The one that AI means: it has the same value, otherwise it is the first of that name without a vote of this AI. */
function pick(
  drafts: TotalDraft[],
  reader: Reader,
  value: number,
  is: (one: TotalDraft) => boolean,
) {
  const free = drafts.filter(
    (one) =>
      is(one) &&
      !one.votes.some((vote) => vote.reader === reader && vote.value !== null),
  );
  return free.find((one) => has(one, value)) ?? free[0];
}

function addTotals(
  drafts: TotalDraft[],
  { reader, page: read, only }: AiReading,
  page: number,
  at: number,
): TotalDraft[] {
  let all = drafts;
  /** What this reading has named so far. */
  const named = new Set<string>();
  const vote = (one: TotalDraft, value: number) => {
    named.add(one.id);
    all = all.map((other) =>
      other.id === one.id
        ? { ...other, votes: withVote(other.votes, reader, value) }
        : other,
    );
  };
  const add = (
    id: string,
    value: number,
    more: Pick<TotalDraft, "name" | "of" | "date">,
  ) => {
    const own = `${page}.${only ? "b" : "a"}${at}.${id}`;
    named.add(own);
    all = [
      ...all,
      {
        id: own,
        page,
        exact: false,
        top: null,
        bottom: null,
        votes: [{ reader, value }],
        ...more,
      },
    ];
  };
  /** Those with an amount that another reading has too come first. So none is taken for the total beside it. */
  const inTurn = <T extends { amount: string }>(
    list: T[],
    is: (one: TotalDraft, printed: T) => boolean,
  ) => {
    const isSeen = (printed: T) => {
      const { amount } = printed;
      const value = toMoney(amount);
      return (
        value !== null && all.some((one) => is(one, printed) && has(one, value))
      );
    };
    return [...list.entries()].sort(
      ([, a], [, b]) => Number(isSeen(b)) - Number(isSeen(a)),
    );
  };
  /** An earlier look of this AI has it already. A second look at one total does not make two of it. */
  const isKnown = (is: (one: TotalDraft) => boolean, value: number) => {
    const open = all.filter((one) => is(one) && !named.has(one.id));
    const known = open.find((one) => has(one, value)) ?? open[0];
    if (known) named.add(known.id);
    return !!known;
  };
  for (const [name, text] of Object.entries(read.totals)) {
    const value = toMoney(text);
    if (value === null) continue;
    const isIt = (one: TotalDraft) => one.name === name && !one.part;
    // A second "gross" is what has to be paid, see settle().
    const second = all.filter((one) => one.name === "gross" && !one.part)[1];
    const parts = all.filter((one) => one.name === name && one.part);
    const own = pick(all, reader, value, isIt);
    if (own) vote(own, value);
    else if (name === "net" && second && !all.some(isIt)) vote(second, value);
    else if (parts.length) {
      // A later reading that comes to the same as the parts settles it.
      const isDoubted = !addParts(parts, value, vote);
      all = all.map((one) =>
        parts.some(({ id }) => id === one.id) ? { ...one, isDoubted } : one,
      );
    } else if (!all.some(isIt))
      add(name, value, {
        name: name as TotalDraft["name"],
        of: null,
        date: null,
      });
  }
  for (const [i, { section, amount }] of inTurn(
    read.subtotals,
    ({ name, of }, { section }) =>
      name === "subtotal" && isSameHeading(of ?? "", section ?? ""),
  )) {
    const value = toMoney(amount);
    if (value === null) continue;
    const isIt = ({ name, of }: TotalDraft) =>
      name === "subtotal" && isSameHeading(of ?? "", section ?? "");
    const own = pick(all, reader, value, isIt);
    if (own) vote(own, value);
    else if (!isKnown(isIt, value))
      add(`s${i}`, value, { name: "subtotal", of: section, date: null });
  }
  for (const [i, { ref, date, amount }] of inTurn(
    read.receipts,
    ({ name }) => name === "receipt",
  )) {
    const value = toMoney(amount);
    if (value === null) continue;
    const isNumbered = ({ name, of, alsoOf }: TotalDraft) =>
      name === "receipt" &&
      !!sameNumber(ref) &&
      [of, alsoOf].some((one) => sameNumber(one ?? "") === sameNumber(ref));
    const isAlike = (one: TotalDraft) =>
      one.name === "receipt" &&
      has(one, value) &&
      (!one.of || !ref) &&
      (!one.date || !date || one.date === date);
    const own =
      pick(all, reader, value, isNumbered) ?? pick(all, reader, value, isAlike);
    if (own) {
      vote(own, value);
      all = all.map((one) =>
        one.id === own.id ? withReceipt(one, ref, date) : one,
      );
    } else if (!isKnown(isNumbered, value) && !isKnown(isAlike, value))
      add(`r${i}`, value, { name: "receipt", of: ref, date });
  }
  return all;
}

/**
 * AI gives one discount where the bill prints several. It speaks for them only if they come to the same. False: it says
 * something else than they do.
 */
function addParts(
  parts: TotalDraft[],
  value: number,
  vote: (one: TotalDraft, value: number) => void,
): boolean {
  if (parts.length === 1) {
    vote(parts[0]!, value);
    return true;
  }
  const values = parts.map(({ votes }) => shown(votes));
  if (values.reduce<number>((sum, one) => sum + (one ?? NaN), 0) !== value)
    return false;
  parts.forEach((part, i) => vote(part, values[i]!));
  return true;
}

/** All totals, subtotals and receipts of a photo page that any reading has. */
export function totalsOfPhoto(
  photo: PhotoReading | null,
  readings: AiReading[],
  page: number,
): SeenTotal[] {
  let drafts = totalsOfPhone(photo?.totals ?? [], page);
  // A page on which AI found no total of the bill is not given one. The phone took something else for it.
  const whole = readings.find(({ only }) => !only)?.page;
  if (whole && !Object.keys(whole.totals).length)
    drafts = drafts.filter(
      ({ name }) => name === "subtotal" || name === "receipt",
    );
  for (const [at, reading] of readings.entries())
    if (!reading.only || reading.only.want === "totals")
      drafts = addTotals(drafts, reading, page, at);
  return drafts.map(({ votes, isDoubted, ...draft }) => {
    const figure = resolve(votes);
    return {
      ...draft,
      figure: isDoubted ? { ...figure, trust: "disputed" as const } : figure,
    };
  });
}

/** A row that is copied from PDF text. */
export function rowOfPdf(
  row: ReadRow,
  at: number,
  page: number,
  section: string | null,
): SeenRow {
  return {
    id: `${page}.p${at}`,
    page,
    exact: true,
    readers: ["pdf_text"],
    lackedBy: [],
    section: exact(section),
    serial: row.serial,
    top: row.top,
    bottom: row.bottom,
    unit: row.unit,
    text: exact(row.text),
    from: exact(row.from),
    to: exact(row.to),
    figures: Object.fromEntries(
      fields.flatMap((name) =>
        row[name] ? [[name, exact(figureOf(name, row[name]))]] : [],
      ),
    ),
    leftOver: false,
    serialTwice: true,
  };
}
