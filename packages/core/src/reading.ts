import type { PageAnswer, Place, Removed } from "./pages/types";
import settings from "./data/reading.json" with { type: "json" };
import {
  ladderSettings,
  nextReading,
  type PageState,
  type Reading,
  type Results,
  type Step,
  type Target,
  type Why,
} from "./device-reading/ladder";
import type { PdfReading } from "./device-reading/read-pdf";
import type { Ink, PhotoReading } from "./device-reading/read-photo";
import { firstPage, type Carry } from "./device-reading/rows";
import type { Plan, Rating } from "./record/types";
import type { Header, PageText, ReadPage } from "./schema";

// What is kept about the reading of a bill, and what it says. It is locked on the phone, so a reload repeats nothing
// that is finished. Nothing here chooses a step: that is nextReading.

/** Why this phone does not read photos. */
export type DeviceUnfit =
  | "no_wasm"
  | "low_memory"
  | "load_failed"
  | "data_saver"
  | "slow_network"
  | "interrupted";

/** A part of a page that AI looks at once more. The rows are named by their ids, and "stay" is the stay dates. */
export type LookTarget = {
  page: number;
  want: "rows" | "totals" | "dates";
  why: "rows_disagree" | "total_doubtful" | "dates_doubtful" | "confirm";
  ids: string[];
};

/** A cut-out of a page that the phone read. It is saved as soon as it has ended, and is not sent again. */
export type Crop = Omit<LookTarget, "page" | "why"> & {
  why: Exclude<LookTarget["why"], "confirm">;
  /** Every row in the picture, from top to bottom. */
  around: string[];
  /** Null: it failed. */
  page: ReadPage | null;
  /** The answer about all rows was cut off, and this is the first half of them. These are the rest. */
  left?: string[];
};

/** A second or third look, after AI read the whole page, or to confirm an amount. */
export type LookRecord = LookTarget & {
  /** The page it belongs to, whatever its number is now: its file, and its number in that file. */
  file: number;
  at: number;
  look: "check" | "again";
  around: string[];
  /**
   * How many cut-outs and readings of its whole page were there when it was sent. One that comes later goes behind it,
   * so that a row which only this look found stays the same row. Without it, the look is behind all of them.
   */
  after?: number;
  /** "sent" is saved before the request leaves. If it is still there after a reload, the look is sent once more. */
  state: "sent" | "read" | "failed";
  reading: ReadPage | null;
  /** The answer about all rows was cut off, and this is one half of them. A half is never cut again. */
  half?: true;
};

/** What is doubtful on a page that the phone read, worked out for the whole bill. */
export type Doubts = {
  /** The rows of the page, and how many of them are doubtful. */
  rows: number;
  doubtful: number;
  targets: Target[];
};

export type PageRecord = {
  /** The file it is in, and its number in that file, from 1. */
  file: number;
  at: number;
  handledAs: "pdf" | "photo";
  /**
   * The page was begun by a version that notes what the checks need, such as tax that is not read. A page saved before
   * that has none of it, so its bill is not checked.
   */
  forChecks?: true;
  /** The same for photos: the page was begun by a version that notes what the checks need of a photo. */
  forPhotos?: true;
  results: Results;
  hasPieces: boolean;
  canDraw: boolean;
  keptAnyway: boolean;
  /** F4 S64: added to a bill that had been read. It is part of the checks only once it has been read itself. */
  added?: true;
  /** What each reader saw, saved as soon as it has finished. */
  paddle: PageText | null;
  tesseract: PageText | null;
  ink: Ink | null;
  /** How the page lies in its photo, so that the second reader need not look for it again. */
  pose: { turn: 0 | 90 | 180 | 270; tilt: number } | null;
  /** The photo ends too early, so a part of the page is missing in it. */
  cutOff: boolean;
  pdf: PdfReading | null;
  photo: PhotoReading | null;
  /** The page as AI read it. Null also if AI said that it is no bill. */
  ai: ReadPage | null;
  crops?: Crop[];
  doubts?: Doubts;
  /** Why AI was asked, for the record of how each page was read. No text of the bill. */
  aiWhy: Why[];
  /** The step that is running now. If it is still here after a reload, it was interrupted. */
  running: Step | null;
  interruptions: number;
  /** Saved before the first AI request for this page is sent. */
  asked: boolean;
  /** AI help was granted for this page. */
  reserved: boolean;
  /** "family": they went on without it. "stopped": they stopped waiting before it was read. */
  leftOut: "family" | "stopped" | null;
};

/** Why AI cannot help now. "all" is false if only pages without a reservation are refused. */
export type NoHelp = {
  code: "DAILY_LIMIT" | "MONTHLY_LIMIT" | "COST_LIMIT" | "BUSY";
  /** When it can be tried again, as a time of the clock. */
  from: number | null;
  all: boolean;
};

/** What the family can correct. */
export type Stay = Pick<Header, "hospital" | "admitted" | "discharged">;

/** A line as the family set it right. It stays with the line only as long as that line was read the same way. */
export type LineEdit = {
  /** The file of its page, the number of the page in that file, and the place of the line on the page, from 1. */
  file: number;
  at: number;
  line: number;
  /** On a photo: which row it is, whatever stands above it now, and its figures before any sum changed them. */
  row?: {
    id: string;
    qtyMilli: number | null;
    ratePaise: number | null;
    amountPaise: number | null;
  };
  was: {
    source: PageSource;
    text: string;
    qtyMilli: number | null;
    ratePaise: number | null;
    amountPaise: number | null;
  };
  text: string;
  qtyMilli: number | null;
  ratePaise: number | null;
  amountPaise: number | null;
};

/** Which reader the lines of a page come from. */
export type PageSource = "ai" | "pdf" | "photo";

export const sourceOf = ({ results }: PageRecord): PageSource =>
  results.O3?.ok || results.P2?.ok ? "ai" : results.P1?.ok ? "pdf" : "photo";

/** "Will ask" or "Not pursuing", by the key of a point. */
export type Mark = "ask" | "not_pursuing";

export type OwnLetter = { text: string; basis: string };

export type BillRecord = {
  /** The readers this bill began with. */
  readers: string;
  /** Time that the phone spent on reading, and on how many photo pages. */
  deviceMs: number;
  photoPages: number;
  timeouts: number;
  deviceUnfit: DeviceUnfit | null;
  /** What the family said when they were asked about the download on mobile data. */
  download: "agreed" | "declined" | null;
  token: string | null;
  pagesReserved: number;
  extraLooks: number;
  looksUsed: number;
  noHelp: NoHelp | null;
  /** The looks after the pages were read. */
  looks?: LookRecord[];
  /** The family went on from the first look to the bill check. A new reading opens the first look again. */
  firstLookLeft?: boolean;
  /** Whether a second AI takes the second looks. The server says so. */
  secondReader?: "same" | "other";
  /** What the family changed of the hospital and dates. A date they took out is null. */
  corrected: Partial<Stay> | null;
  /** Lines that the family set right. */
  edits?: LineEdit[];
  marks?: Record<string, Mark>;
  /** F6 S71: the letters that the family changed, with what each was made from. Never sent anywhere. */
  letters?: Partial<Record<"query" | "item", OwnLetter>>;
  /** F6 S74.1: at least one paper was downloaded. */
  downloaded?: boolean;
  /** F4: what the family said about the pages, the pages that are not part of the bill, and their order. */
  answers?: PageAnswer[];
  removed?: Removed[];
  order?: Place[];
  /** F7: which AI read for this bill, as the server named it. It is part of the reader versions of a saved record. */
  aiTags?: { first?: string; second?: string };
  /** F7 S84: the stages that were counted, so that each is counted once, also after a reload. */
  counted?: ("read" | "looked_again" | "report")[];
  /** F7: what the family answered on "Before you go". It leaves the phone only in a copy that they agree to keep. */
  ratings?: Record<string, Rating>;
  usefulness?: number;
  recommend?: number;
  plan?: Plan;
  /**
   * F7 S78.2: the deletion code of this check, kept here before anything is sent, and what became of the copy. "sent":
   * no answer has said whether it arrived.
   */
  copy?: { code: string; state: "made" | "sent" | "saved" | "deleted" };
};

export const newBill = (readers: string): BillRecord => ({
  readers,
  deviceMs: 0,
  photoPages: 0,
  timeouts: 0,
  deviceUnfit: null,
  download: null,
  token: null,
  pagesReserved: 0,
  extraLooks: 0,
  looksUsed: 0,
  noHelp: null,
  corrected: null,
});

export const newPage = (
  file: number,
  at: number,
  handledAs: PageRecord["handledAs"],
): PageRecord => ({
  file,
  at,
  handledAs,
  forChecks: true,
  forPhotos: true,
  results: {},
  hasPieces: handledAs === "pdf",
  canDraw: true,
  keptAnyway: false,
  paddle: null,
  tesseract: null,
  ink: null,
  pose: null,
  cutOff: false,
  pdf: null,
  photo: null,
  ai: null,
  aiWhy: [],
  running: null,
  interruptions: 0,
  asked: false,
  reserved: false,
  leftOut: null,
});

/**
 * Whether the phone has no time for another photo page. After two pages it is known how long one takes, so that every
 * page that fits is read.
 */
export function isTooSlow({ deviceMs, photoPages, timeouts }: BillRecord) {
  const page = photoPages >= 2 ? deviceMs / photoPages : 1;
  return (
    timeouts >= settings.timeoutsInBill ||
    deviceMs + page > settings.billLimitSeconds * 1000
  );
}

/** What nextReading has to know of a page. */
export function stateOf(
  bill: BillRecord,
  page: PageRecord,
  number: number,
): PageState {
  const { noHelp } = bill;
  return {
    page: number,
    handledAs: page.handledAs,
    results: page.results,
    hasPieces: page.hasPieces,
    canDraw: page.canDraw,
    noMoney: hasNoMoney(page),
    keptAnyway: page.keptAnyway,
    device: bill.deviceUnfit
      ? "device_unfit"
      : isTooSlow(bill)
        ? "too_slow"
        : "ready",
    ai: noHelp && (noHelp.all || !page.reserved) ? "unavailable" : "ready",
    asked: page.asked,
    looksLeft: bill.extraLooks - bill.looksUsed,
    setting: ladderSettings,
    // What is doubtful depends on the whole bill, so it is worked out apart, see evidence.ts.
    rows: page.doubts
      ? Array.from({ length: page.doubts.rows }, (_, i) => ({
          doubtful: i < page.doubts!.doubtful ? ["amount"] : [],
        }))
      : (page.photo?.rows ?? []).map(() => ({ doubtful: [] })),
    totals: page.photo?.totals ?? [],
    missingRows: page.cutOff || (page.photo?.missingRows ?? false),
    targets: page.doubts?.targets ?? [],
  };
}

export const nextFor = (
  bill: BillRecord,
  page: PageRecord,
  number: number,
): Reading => nextReading(stateOf(bill, page, number));

function hasNoMoney({ results, pdf, photo, ai }: PageRecord) {
  if (results.O3?.ok || results.P2?.ok) return ai === null || !ai.isBill;
  if (results.P1?.ok) return pdf?.noMoney ?? false;
  return photo?.noMoney ?? false;
}

/** Every row was seen, and some of them are looked at once more. That comes after the first look. */
const isLookedAtAgain = (step: Reading) =>
  step.do === "ai" && step.step === "O2";

/** The page itself is read, or nothing more is tried for it, unless something changes. */
export function isFinished(bill: BillRecord, page: PageRecord, number: number) {
  if (page.leftOut) return true;
  const step = nextFor(bill, page, number);
  return (
    ["accept", "ask_keep", "keep", "give_up"].includes(step.do) ||
    isLookedAtAgain(step)
  );
}

/** The page has to be sent for AI help, and was not yet. */
export function needsHelp(bill: BillRecord, page: PageRecord, number: number) {
  const step = nextFor(bill, page, number);
  return !page.leftOut && step.do === "ai" && !isLookedAtAgain(step);
}

/**
 * F5 Q8: answered by the founder on 30 December 2026. Doubtful rows that nobody could look at again do not make a page less read: every row of it was seen,
 * and each point names what it could not confirm.
 */
function isOnlyDoubtful(state: PageState) {
  const { results, missingRows, rows } = state;
  const doubtful = rows.filter((row) => row.doubtful.length).length;
  return (
    !!results.O1?.ok &&
    !missingRows &&
    doubtful <= state.setting.doubtLimit * rows.length
  );
}

export type PageStatus =
  /** Every row was seen. */
  | "read"
  /** Some of it was read, but not all. */
  | "partly"
  /** The family left it out, or stopped waiting for it. */
  | "skipped"
  | "stopped"
  /** It needed AI, and AI could not help now. */
  | "not_sent"
  /** Everything was tried. */
  | "failed";

/** What became of a page, or null while something can still be tried. */
export function statusOf(
  bill: BillRecord,
  page: PageRecord,
  number: number,
): PageStatus | null {
  const next = nextFor(bill, page, number);
  const step = next.do;
  // F4 S61.2: a page with nothing to check counts as read. The question whether to keep it comes with the others.
  if (step === "accept" || step === "ask_keep" || isLookedAtAgain(next))
    return "read";
  if (step === "keep" && isOnlyDoubtful(stateOf(bill, page, number)))
    return "read";
  if (page.leftOut) return page.leftOut === "stopped" ? "stopped" : "skipped";
  if (step === "keep")
    return hasRows(page) || page.photo?.totals.length ? "partly" : "failed";
  if (step !== "give_up") return null;
  return bill.noHelp && !page.results.O3 ? "not_sent" : "failed";
}

/**
 * F4 Q10: assumed. The pages that the checks run on. An added page that was not read, or not yet, changes nothing: the
 * result of the other pages stays.
 */
export const isCounted = (bill: BillRecord, page: PageRecord, number: number) =>
  !page.added || statusOf(bill, page, number) === "read";

/**
 * The same pages, with nothing on the ones that do not count yet. Each page keeps its place, so that a line, a point
 * and a mark keep their number.
 */
export const asCounted = (
  bill: BillRecord,
  records: PageRecord[],
): PageRecord[] =>
  records.map((page, i) =>
    isCounted(bill, page, i + 1)
      ? page
      : {
          ...newPage(page.file, page.at, "pdf"),
          added: true,
          hasPieces: false,
          canDraw: false,
        },
  );

/** What goes on from the pages before this one. Rows of a page that was not read cannot be counted. */
export function carryTo(pages: PageRecord[], index: number): Carry {
  for (let i = index - 1; i >= 0; i--) {
    const page = pages[i]!;
    const carry = carryFrom(page);
    if (carry)
      return i === index - 1
        ? carry
        : { ...carry, serial: null, linesPaise: undefined };
  }
  return index > 0
    ? { ...firstPage, after: 1, linesPaise: undefined }
    : firstPage;
}

function carryFrom({ results, pdf, photo, ai }: PageRecord): Carry | null {
  if (ai) {
    const last = ai.rows.at(-1);
    return {
      ...firstPage,
      ...(photo?.carry ?? pdf?.carry),
      section: last?.section ?? null,
      serial: ai.rows.findLast(({ serial }) => serial !== null)?.serial ?? null,
      after: 0,
      linesPaise: undefined,
    };
  }
  if (results.P1?.ok) return pdf!.carry;
  return results.O1?.ok ? (photo?.carry ?? null) : null;
}

/** The best reading of a page, by AI or by our rules for a PDF. Null if there is only what the photo readers saw. */
export const pageOf = ({ results, pdf, ai }: PageRecord): ReadPage | null =>
  results.O3?.ok || results.P2?.ok
    ? ai
    : results.P1?.ok
      ? (pdf?.page ?? null)
      : null;

/** What the photo readers saw, if there is nothing better. AI can also say that the page is no bill. Then nothing counts. */
export const photoOf = ({ results, photo }: PageRecord) =>
  results.O3?.ok || results.P2?.ok || results.P1?.ok ? null : photo;

/** Whether any row of the page was seen. */
export const hasRows = (page: PageRecord) =>
  (pageOf(page) ?? photoOf(page) ?? { rows: [] }).rows.length > 0;

/**
 * The pages as what is doubtful on them is worked out. An added page with rows counts here before it is read to the
 * end: left out, it would have no doubts, so it would count as read, and then have them again.
 */
export const asDoubted = (records: PageRecord[]): PageRecord[] =>
  records.map((page) =>
    page.added && hasRows(page) ? { ...page, added: undefined } : page,
  );
