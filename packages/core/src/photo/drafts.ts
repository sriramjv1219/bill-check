import { alike } from "../device-reading/columns";
import { isForeign, shown } from "../device-reading/compare";
import { toMoney } from "../device-reading/figures";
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
import { figureOf, letters, matchRows } from "./match-ai";
import type { AiReading, Figure, Gap, SeenRow, SeenTotal } from "./types";
import { exact, resolve } from "./votes";

// Puts what AI saw beside what the readers of the phone saw: rows and totals, each with a vote of every reading.
// Nothing is decided here. That is resolve().

/** A row while votes are still added to it. */
type Draft = Omit<
  SeenRow,
  "section" | "text" | "from" | "to" | "figures" | "exact"
> & {
  sections: Vote<string>[];
  names: Vote<string>[];
  from: Vote<IsoDate>[];
  to: Vote<IsoDate>[];
  numbers: Partial<Record<FigureField, Vote<number | string>[]>>;
  /** Only the readers of the phone saw it, and it is in a language that they cannot read. */
  foreign: boolean;
};

const fields = ["qty", "rate", "mrp", "discount", "tax", "amount"] as const;

const digits = (text: string) => text.replace(/\D/g, "");
/** Two readings of one heading. A letter can be wrong, but "Ward 1" is not "Ward 2". */
export const isSameHeading = (a: string, b: string) =>
  digits(a) === digits(b) && alike(letters(a), letters(b)) >= 0.8;

/** What the readings say of the heading above a row. One that we know is written right. */
export function headingOf(votes: Vote<string>[]): Figure<string> {
  const names = votes.flatMap(({ value }) => value ?? []);
  const known = names.filter((name) => isSection(name, [], false));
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
    sections: row.sections ?? [],
    names: row.text,
    from: row.dates.from,
    to: row.dates.to,
    serial: row.serial,
    top: row.top,
    bottom: row.bottom,
    unit: row.unit,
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
    unit: draft.unit ?? row.unit,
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
): { drafts: Draft[]; of: (string | null)[] } {
  const { reader, only } = reading;
  const read = reading.page.rows;
  const headings = headingsOf(reading, before);
  const looked = only
    ? drafts.filter(({ id }) => only.ids.includes(id))
    : drafts;
  const found = matchRows(looked.map(seen), read).map((i) =>
    i === null ? null : looked[i]!.id,
  );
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
  for (const [i, row] of read.entries()) {
    if (found[i] !== null) continue;
    const above = of.slice(0, i).findLast((id) => id !== null) ?? null;
    const below = found.slice(i + 1).find((id) => id !== null) ?? null;
    const where = above ? next.findIndex(({ id }) => id === above) + 1 : 0;
    // In a cut-out, a row at the edge is cut off, and one between two blocks has no sure place.
    if (only && (!above || !below || next[where]?.id !== below)) continue;
    const id = only ? `${page}.b${at}.${i}` : `${page}.a${i}`;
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
      top: placed && !only ? row.top : null,
      bottom: placed && !only ? row.bottom : null,
      unit: null,
      numbers: {},
      leftOver: false,
      foreign: false,
    };
    next = next.toSpliced(where, 0, withRow(draft, row, reader, headings[i]!));
    of[i] = id;
  }
  return { drafts: next, of };
}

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
        resolve(votes),
      ]),
    ),
    leftOver: draft.leftOver,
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

/** All rows of a photo page that any reading has, and the places where something is that nobody could read. */
export function rowsOfPhoto(
  photo: PhotoReading | null,
  readings: AiReading[],
  page: number,
  before: string | null,
  cutOff: boolean,
  isKnown: (name: string) => boolean,
): { rows: SeenRow[]; gaps: Gap[] } {
  const ran = photo ? ranOn(photo) : [];
  let drafts = (photo?.rows ?? []).map((row, i) =>
    fromPhone(row, i, page, ran, isKnown),
  );
  const first = drafts;
  const gaps: Gap[] = [];
  for (const [at, reading] of readings.entries()) {
    if (reading.only && reading.only.want !== "rows") continue;
    const added = withAi(drafts, reading, page, at, before, ran);
    drafts = added.drafts;
    for (const { afterRow, reason } of reading.page.unread) {
      // AI gives the place. One that cannot be right is moved to the nearest end, because a missing row is never hidden.
      const place = Math.min(
        Math.max(Math.floor(afterRow), 0),
        added.of.length,
      );
      gaps.push({
        after: added.of.slice(0, place).findLast((id) => id !== null) ?? null,
        reason: reason === "language" ? "language" : "other",
      });
    }
  }
  const idBefore = (place: number) =>
    place > 0 ? (first[place - 1]?.id ?? null) : null;
  for (const place of photo?.gaps ?? []) {
    const after = idBefore(place);
    const next = drafts[drafts.findIndex(({ id }) => id === after) + 1];
    // AI has a row there that no reader of the phone had.
    if (!next || next.readers.some((reader) => !reader.startsWith("ai")))
      gaps.push({ after, reason: "other" });
  }
  if (cutOff && drafts.length)
    gaps.push({ after: drafts.at(-1)!.id, reason: "other" });

  const printed = new Set(
    drafts.flatMap(({ numbers }) => Object.keys(numbers) as FigureField[]),
  );
  const rows: SeenRow[] = [];
  const gone = new Map<string, string | null>();
  for (const draft of drafts) {
    if (draft.foreign) {
      const after = rows.at(-1)?.id ?? null;
      gone.set(draft.id, after);
      gaps.push({ after, reason: "language" });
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
  return {
    rows,
    gaps: gaps.map(({ after, reason }) => ({
      after: after !== null && gone.has(after) ? gone.get(after)! : after,
      reason,
    })),
  };
}

type TotalDraft = Omit<SeenTotal, "figure"> & { votes: Vote<number>[] };

function totalsOfPhone(totals: VotedTotal[], page: number): TotalDraft[] {
  return totals.flatMap((total, i) => {
    const { name, part, of, date, top, bottom, votes, other } = total;
    const draft = { page, exact: false, top, bottom };
    const one = {
      ...draft,
      id: `${page}.t${i}`,
      name,
      ...(part && { part }),
      of,
      date,
    };
    // The readers see two different labels here. Then each of them is a total that one reader saw.
    return other
      ? [
          { ...one, votes: votes.slice(0, 1) },
          { ...draft, id: `${page}.u${i}`, ...other, votes: votes.slice(1) },
        ]
      : [{ ...one, votes }];
  });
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
): TotalDraft[] {
  let all = drafts;
  const vote = (one: TotalDraft, value: number) => {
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
    all = [
      ...all,
      {
        id: `${page}.${only ? "b" : "a"}${id}`,
        page,
        exact: false,
        top: null,
        bottom: null,
        votes: [{ reader, value }],
        ...more,
      },
    ];
  };
  for (const [name, text] of Object.entries(read.totals)) {
    const value = toMoney(text);
    if (value === null) continue;
    const named = (one: TotalDraft) => one.name === name && !one.part;
    // A second "gross" is what has to be paid, see settle().
    const second = all.filter((one) => one.name === "gross" && !one.part)[1];
    const parts = all.filter((one) => one.name === name && one.part);
    const own = pick(all, reader, value, named);
    if (own) vote(own, value);
    else if (name === "net" && second && !all.some(named)) vote(second, value);
    else if (parts.length) addParts(parts, value, vote);
    else if (!all.some(named))
      add(name, value, {
        name: name as TotalDraft["name"],
        of: null,
        date: null,
      });
  }
  for (const [i, { section, amount }] of read.subtotals.entries()) {
    const value = toMoney(amount);
    if (value === null) continue;
    const own = pick(
      all,
      reader,
      value,
      ({ name, of }) =>
        name === "subtotal" && isSameHeading(of ?? "", section ?? ""),
    );
    if (own) vote(own, value);
    else add(`s${i}`, value, { name: "subtotal", of: section, date: null });
  }
  for (const [i, { ref, date, amount }] of read.receipts.entries()) {
    const value = toMoney(amount);
    if (value === null) continue;
    const own =
      pick(
        all,
        reader,
        value,
        ({ name, of }) =>
          name === "receipt" && letters(of ?? "") === letters(ref),
      ) ??
      pick(
        all,
        reader,
        value,
        (one) =>
          one.name === "receipt" &&
          has(one, value) &&
          (!one.date || !date || one.date === date),
      );
    if (own) vote(own, value);
    else add(`r${i}`, value, { name: "receipt", of: ref, date });
  }
  return all;
}

/** AI gives one discount where the bill prints several. It speaks for them only if they come to the same. */
function addParts(
  parts: TotalDraft[],
  value: number,
  vote: (one: TotalDraft, value: number) => void,
) {
  if (parts.length === 1) return vote(parts[0]!, value);
  const values = parts.map(({ votes }) => shown(votes));
  if (values.reduce<number>((sum, one) => sum + (one ?? NaN), 0) === value)
    parts.forEach((part, i) => vote(part, values[i]!));
}

/** All totals, subtotals and receipts of a photo page that any reading has. */
export function totalsOfPhoto(
  photo: PhotoReading | null,
  readings: AiReading[],
  page: number,
): SeenTotal[] {
  let drafts = totalsOfPhone(photo?.totals ?? [], page);
  for (const reading of readings)
    if (!reading.only || reading.only.want === "totals")
      drafts = addTotals(drafts, reading, page);
  return drafts.map(({ votes, ...total }) => ({
    ...total,
    figure: resolve(votes),
  }));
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
  };
}
