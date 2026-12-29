import { describe, expect, test } from "vitest";
import {
  nextReading,
  type PageState,
  type Reading,
  type StepResult,
  type Target,
  type Why,
} from "./ladder";

const rows = (count: number, doubtful = 0): PageState["rows"] =>
  Array.from({ length: count }, (_, i) => ({
    doubtful: i < doubtful ? ["qty"] : [],
  }));
const page = (change: Partial<PageState> = {}): PageState => ({
  page: 1,
  handledAs: "photo",
  results: {},
  hasPieces: false,
  canDraw: true,
  noMoney: false,
  keptAnyway: false,
  device: "ready",
  ai: "ready",
  asked: false,
  looksLeft: 2,
  setting: { route: "device_first", pdfRules: true, doubtLimit: 0.4 },
  rows: [],
  totals: [],
  missingRows: false,
  targets: [],
  ...change,
});
const pdf = (change: Partial<PageState> = {}) =>
  page({ handledAs: "pdf", hasPieces: true, ...change });
const failed = (why: Why | null = null): StepResult => ({ ok: false, why });
const worked: StepResult = { ok: true, why: null };
const target = (want: Target["want"], why: Target["why"]): Target[] => [
  { want, why, ids: ["a"] },
];
const set = (change: Partial<PageState["setting"]>) => ({
  ...page().setting,
  ...change,
});
const words = (reading: Reading) =>
  reading.do === "ai"
    ? `${reading.step} ${reading.look} ${reading.why}`
    : reading.do === "device"
      ? reading.step
      : reading.do;

describe("S25.2 each case of the design goes to the step that it names", () => {
  test.each<[string, PageState, string]>([
    ["PDF start", pdf(), "P1"],
    ["PDF passed", pdf({ results: { P1: worked } }), "accept"],
    [
      "columns not found",
      pdf({ results: { P1: failed("no_columns") } }),
      "P2 first no_columns",
    ],
    [
      "incomplete",
      pdf({ results: { P1: failed("incomplete_text") } }),
      "P2 first incomplete_text",
    ],
    [
      "rules crash",
      pdf({ results: { P1: failed("pdf_failed") } }),
      "P2 first pdf_failed",
    ],
    [
      "PDF rules off",
      pdf({ setting: set({ pdfRules: false }) }),
      "P2 first setting",
    ],
    [
      "pdf.js fails, drawable",
      pdf({ hasPieces: false, results: { P1: failed() } }),
      "O1",
    ],
    [
      "pdf.js fails, not drawable",
      pdf({ hasPieces: false, canDraw: false, results: { P1: failed() } }),
      "give_up",
    ],
    ["text not real", page(), "O1"],
    [
      "P2 failed, why null",
      pdf({ results: { P1: failed("no_columns"), P2: failed() }, asked: true }),
      "O1",
    ],
    [
      "P2 passed",
      pdf({ results: { P1: failed("no_columns"), P2: worked }, asked: true }),
      "accept",
    ],
    [
      "AI unavailable for P2",
      pdf({ ai: "unavailable", results: { P1: failed("no_columns") } }),
      "O1",
    ],
    [
      "PDF rules off, AI unavailable",
      pdf({ ai: "unavailable", setting: set({ pdfRules: false }) }),
      "O1",
    ],
    ["device unfit", page({ device: "device_unfit" }), "O3 first device_unfit"],
    [
      "unfit, no AI",
      page({ device: "device_unfit", ai: "unavailable" }),
      "give_up",
    ],
    [
      "reader failed",
      page({ results: { O1: failed("reader_failed") }, rows: rows(5, 5) }),
      "O3 first reader_failed",
    ],
    [
      "reader failed, no AI",
      page({
        ai: "unavailable",
        results: { O1: failed("reader_failed") },
        rows: rows(5, 5),
      }),
      "keep",
    ],
    ["too slow", page({ device: "too_slow" }), "O3 first too_slow"],
    ["too slow, no AI", page({ device: "too_slow", ai: "unavailable" }), "O1"],
    [
      "ai_first",
      page({ setting: set({ route: "ai_first" }) }),
      "O3 first setting",
    ],
    [
      "no columns",
      page({ results: { O1: failed("no_columns") } }),
      "O3 first no_columns",
    ],
    [
      "no columns after P2",
      page({
        results: {
          P1: failed("no_columns"),
          P2: failed(),
          O1: failed("no_columns"),
        },
        asked: true,
      }),
      "O3 retake no_columns",
    ],
    [
      "text, no money",
      page({ results: { O1: worked }, noMoney: true }),
      "ask_keep",
    ],
    [
      "kept anyway",
      page({ results: { O1: worked }, noMoney: true, keptAnyway: true }),
      "accept",
    ],
    [
      "no money, PDF",
      pdf({ results: { P1: worked }, noMoney: true }),
      "ask_keep",
    ],
    [
      "row missing",
      page({ results: { O1: worked }, rows: rows(9), missingRows: true }),
      "O3 first missing_rows",
    ],
    [
      "row missing, no AI",
      page({
        ai: "unavailable",
        results: { O1: worked },
        rows: rows(9),
        missingRows: true,
      }),
      "keep",
    ],
    [
      "over 40%",
      page({
        results: { O1: worked },
        rows: rows(10, 5),
        targets: target("rows", "rows_disagree"),
      }),
      "O3 first too_doubtful",
    ],
    [
      "exactly 40%",
      page({
        results: { O1: worked },
        rows: rows(10, 4),
        targets: target("rows", "rows_disagree"),
      }),
      "O2 check rows_disagree",
    ],
    [
      "total doubtful",
      page({
        results: { O1: worked },
        rows: rows(9),
        targets: target("totals", "total_doubtful"),
      }),
      "O2 check total_doubtful",
    ],
    [
      "dates doubtful",
      page({
        results: { O1: worked },
        rows: rows(9),
        targets: target("dates", "dates_doubtful"),
      }),
      "O2 check dates_doubtful",
    ],
    [
      "O2 settled",
      page({ results: { O1: worked, O2: worked }, rows: rows(9), asked: true }),
      "accept",
    ],
    [
      "O2 did not settle",
      page({
        results: { O1: worked, O2: worked },
        rows: rows(9, 1),
        asked: true,
        targets: target("rows", "rows_disagree"),
      }),
      "accept",
    ],
    [
      "O2 failed",
      page({
        results: { O1: worked, O2: failed() },
        rows: rows(9, 1),
        asked: true,
        targets: target("rows", "rows_disagree"),
      }),
      "keep",
    ],
    [
      "O3 failed, why null",
      page({
        results: { O1: failed("no_columns"), O3: failed() },
        asked: true,
      }),
      "give_up",
    ],
    [
      "O3 failed after rows",
      page({
        results: { O1: worked, O3: failed() },
        rows: rows(9, 5),
        asked: true,
      }),
      "keep",
    ],
    [
      "O3 failed, missing row",
      page({
        results: { O1: worked, O3: failed() },
        rows: rows(9),
        missingRows: true,
        asked: true,
      }),
      "keep",
    ],
    [
      "O3 read",
      page({
        results: { O1: failed("no_columns"), O3: worked },
        rows: rows(9, 2),
        asked: true,
      }),
      "accept",
    ],
    [
      "ai_first, O3 failed",
      page({
        setting: set({ route: "ai_first" }),
        results: { O3: failed() },
        asked: true,
      }),
      "O1",
    ],
    [
      "AI says not a bill",
      page({
        results: { O1: failed("no_columns"), O3: worked },
        asked: true,
        noMoney: true,
      }),
      "ask_keep",
    ],
    [
      "not a bill, kept",
      page({
        results: { O1: failed("no_columns"), O3: worked },
        asked: true,
        noMoney: true,
        keptAnyway: true,
      }),
      "accept",
    ],
    [
      "AI down with doubts",
      page({
        ai: "unavailable",
        results: { O1: worked },
        rows: rows(9, 1),
        targets: target("rows", "rows_disagree"),
      }),
      "keep",
    ],
    [
      "same, try again",
      page({
        results: { O1: worked },
        rows: rows(9, 1),
        targets: target("rows", "rows_disagree"),
      }),
      "O2 check rows_disagree",
    ],
    [
      "no looks left",
      page({
        results: { O1: worked },
        rows: rows(9, 1),
        asked: true,
        looksLeft: 0,
        targets: target("rows", "rows_disagree"),
      }),
      "keep",
    ],
    [
      "nothing doubtful",
      page({ results: { O1: worked }, rows: rows(9) }),
      "accept",
    ],
  ])("%s", (_, state, step) => {
    expect(words(nextReading(state))).toBe(step);
  });
});

test("S25.3 any page comes to an end, no step runs twice, and no failed page counts as read", () => {
  // The same pages every time.
  let seed = 7;
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const chance = (share: number) => random() < share;
  const pick = <T>(from: readonly T[]) =>
    from[Math.floor(random() * from.length)]!;
  const forWholePage: Why[] = [
    "no_columns",
    "device_unfit",
    "reader_failed",
    "too_slow",
    "too_doubtful",
    "missing_rows",
    "setting",
  ];
  const allowed: Record<string, Why[]> = {
    "P2 first": ["no_columns", "incomplete_text", "pdf_failed", "setting"],
    "O3 first": forWholePage,
    "O3 retake": forWholePage,
    "O2 check": ["rows_disagree", "total_doubtful", "dates_doubtful"],
  };

  for (let i = 0; i < 10_000; i++) {
    const isPdf = chance(0.5);
    const state = page({
      handledAs: isPdf ? "pdf" : "photo",
      hasPieces: isPdf && chance(0.8),
      canDraw: !isPdf || chance(0.85),
      device: pick(["ready", "ready", "too_slow", "device_unfit"]),
      ai: chance(0.8) ? "ready" : "unavailable",
      looksLeft: pick([0, 1, 2, 2]),
      setting: set({
        route: chance(0.3) ? "ai_first" : "device_first",
        pdfRules: chance(0.8),
      }),
    });
    const { results } = state;
    let ended = false;
    for (let step = 0; step < 20 && !ended; step++) {
      const next = nextReading(state);
      if (next.do === "ask_keep") {
        state.keptAnyway = true;
        continue;
      }
      if (next.do !== "ai" && next.do !== "device") {
        ended = true;
        if (next.do === "accept")
          expect(
            results.O1?.ok ||
              results.O3?.ok ||
              (state.handledAs === "pdf" && (results.P1?.ok || results.P2?.ok)),
            JSON.stringify(state),
          ).toBe(true);
        continue;
      }
      expect(results[next.step], JSON.stringify(state)).toBeUndefined();
      if (next.do === "ai") {
        expect(allowed[`${next.step} ${next.look}`]).toContain(next.why);
        if (chance(0.2)) {
          state.ai = "unavailable"; // nothing is stored for the step
          continue;
        }
        if (state.asked) state.looksLeft--;
        state.asked = true;
      }
      if (next.step[0] === "O") state.handledAs = "photo";
      const ok = chance(0.6);
      const why =
        ok || next.do === "ai"
          ? null
          : next.step === "P1"
            ? state.hasPieces
              ? pick(["no_columns", "incomplete_text", "pdf_failed"] as const)
              : null
            : pick(["no_columns", "reader_failed"] as const);
      results[next.step] = { ok, why };
      if (next.step === "O1") {
        const count = ok ? 1 + Math.floor(random() * 20) : pick([0, 5]);
        state.noMoney = ok && chance(0.05);
        state.rows = state.noMoney
          ? []
          : rows(count, ok ? Math.floor(random() * count * 0.7) : count);
        state.missingRows = ok && !state.noMoney && chance(0.2);
        state.targets =
          ok && !state.noMoney && chance(0.6)
            ? target("rows", "rows_disagree")
            : [];
      }
      if (next.step === "O3" && ok) {
        state.noMoney = chance(0.1);
        state.keptAnyway = false;
        state.rows = state.noMoney ? [] : rows(8, 1);
      }
      if (next.step === "O2" && ok && chance(0.7)) state.targets = [];
    }
    expect(ended, JSON.stringify(state)).toBe(true);
  }
});
