import settings from "../data/reading.json" with { type: "json" };
import type { LineField } from "../schema";

// The only place that chooses what happens next with a page. No screen and no reader decides for itself. It is pure:
// the same state always gives the same answer.

export type Step = "P1" | "P2" | "O1" | "O2" | "O3";

/** Why the phone needs help. It is sent to the server, which counts it. Never free text. */
export type Why =
  | "no_columns"
  | "incomplete_text"
  | "pdf_failed"
  | "device_unfit"
  | "reader_failed"
  | "too_slow"
  | "too_doubtful"
  | "missing_rows"
  | "rows_disagree"
  | "total_doubtful"
  | "dates_doubtful"
  | "confirm"
  | "setting";

/** What a step gave. A step is here once it has ended, and an AI step only if AI answered or its retries were used up. */
export type StepResult = {
  ok: boolean;
  /** Null when it worked, or when no reason for AI applies. */
  why: Why | null;
  /** Only on a failed AI step. It picks the message: "hard to read" or "could not be read". */
  error?: "UNREADABLE" | "BAD_READING";
};
export type Results = Partial<Record<Step, StepResult>>;

export type Target = {
  want: "rows" | "totals" | "dates";
  why: "rows_disagree" | "total_doubtful" | "dates_doubtful";
  ids: string[];
};

export type PageState = {
  page: number;
  handledAs: "pdf" | "photo";
  /** A step that is already here is never run again. */
  results: Results;
  /** For a PDF page: it has pieces of text, and it can be drawn. For a photo: false and true. */
  hasPieces: boolean;
  canDraw: boolean;
  /** Text but no amount, or AI said that it is not a bill. And the family chose to keep it. */
  noMoney: boolean;
  keptAnyway: boolean;
  device: "ready" | "device_unfit" | "too_slow";
  /** For this page: also unavailable if its allowance was refused. */
  ai: "ready" | "unavailable";
  /** An AI request for this page was already sent. */
  asked: boolean;
  looksLeft: number;
  setting: {
    route: "device_first" | "ai_first";
    pdfRules: boolean;
    doubtLimit: number;
  };
  /** What is doubtful is decided from F5 on. Until then nothing is. */
  rows: { doubtful: LineField[] }[];
  totals: unknown[];
  missingRows: boolean;
  targets: Target[];
};

export type Reading =
  | { do: "device"; step: "P1" | "O1" }
  | {
      do: "ai";
      step: "P2" | "O2" | "O3";
      look: "first" | "retake" | "check";
      why: Why;
      targets: Target[];
    }
  | { do: "accept" }
  /** Not finished, but something is worth keeping. */
  | { do: "keep" }
  | { do: "give_up" }
  | { do: "ask_keep" };

export const ladderSettings = {
  route: settings.route as PageState["setting"]["route"],
  pdfRules: settings.pdfRules,
  doubtLimit: settings.doubtLimit,
};

const doubtfulShare = (rows: PageState["rows"]) =>
  rows.length
    ? rows.filter(({ doubtful }) => doubtful.length).length / rows.length
    : 0;

export function nextReading(s: PageState): Reading {
  const ran = (x: Step) => s.results[x] !== undefined;
  const ok = (x: Step) => s.results[x]?.ok === true;
  const canAsk = s.ai === "ready" && (!s.asked || s.looksLeft > 0);
  const whole = s.asked ? "retake" : "first"; // the page's first reading may be used up
  const askKeep = s.noMoney && !s.keptAnyway;
  const keep: Reading =
    s.rows.length + s.totals.length > 0 ? { do: "keep" } : { do: "give_up" };
  const page = (why: Why): Reading => ({
    do: "ai",
    step: "O3",
    look: whole,
    why,
    targets: [],
  });

  // PDF text
  if (s.handledAs === "pdf") {
    if (ok("P1") || ok("P2"))
      return askKeep ? { do: "ask_keep" } : { do: "accept" };
    if (!ran("P1") && !ran("P2") && s.setting.pdfRules)
      return { do: "device", step: "P1" };
    if (!ran("P2") && s.hasPieces && canAsk)
      return {
        do: "ai",
        step: "P2",
        look: "first",
        why: ran("P1") ? (s.results.P1!.why ?? "pdf_failed") : "setting",
        targets: [],
      };
    if (!s.canDraw) return { do: "give_up" }; // ask for photos or screenshots
    // P3: go on as a photo. run-page.ts draws the page and sets handledAs to "photo"
  }

  if (ok("O3")) return askKeep ? { do: "ask_keep" } : { do: "accept" }; // NOT_A_BILL asks. nextStep() starts the second look, see O3

  // the phone has not read this photo yet
  if (!ran("O1")) {
    if (!ran("O3") && canAsk) {
      if (s.setting.route === "ai_first") return page("setting");
      if (s.device !== "ready") return page(s.device); // device_unfit or too_slow
    }
    return s.device === "device_unfit" ? keep : { do: "device", step: "O1" };
  }

  // the phone has read it, or tried to
  const why: Why | null = !ok("O1")
    ? (s.results.O1!.why ?? "reader_failed")
    : s.missingRows
      ? "missing_rows"
      : doubtfulShare(s.rows) > s.setting.doubtLimit
        ? "too_doubtful"
        : null;
  if (why) return !ran("O3") && canAsk ? page(why) : keep;
  if (askKeep) return { do: "ask_keep" };
  if (s.targets.length === 0) return { do: "accept" }; // targets leave out what AI has already answered
  if (ran("O2")) return s.results.O2!.ok ? { do: "accept" } : keep;
  return canAsk
    ? {
        do: "ai",
        step: "O2",
        look: "check",
        why: s.targets[0]!.why,
        targets: s.targets,
      }
    : keep;
}
