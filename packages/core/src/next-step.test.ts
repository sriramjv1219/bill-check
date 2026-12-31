import { describe, expect, test } from "vitest";
import { nextStep, type BillState, type LookState } from "./next-step";
import type { LookTarget } from "./reading";

const target = (
  want: LookTarget["want"],
  why: LookTarget["why"],
  ids = ["a"],
  page = 1,
): LookTarget => ({ page, want, why, ids });
const rows = target("rows", "rows_disagree");
const totals = target("totals", "total_doubtful");
const sure = target("rows", "confirm");
const look = (
  of: LookTarget,
  look: LookState["look"],
  state: LookState["state"],
): LookState => ({ ...of, look, state });
const bill = (more: Partial<BillState> = {}): BillState => ({
  pages: [
    { page: 1, ai: "ready", asked: true },
    { page: 2, ai: "ready", asked: true },
  ],
  looksLeft: 4,
  secondReader: "same",
  doubtful: [],
  toConfirm: [],
  looks: [],
  pageGap: null,
  askedPages: false,
  ...more,
});
const say = (state: BillState) => {
  const step = nextStep(state);
  return step.do === "look"
    ? `${step.look} ${step.targets.map(({ page, want, why, ids }) => `${page}:${want}:${why}:${ids.join("")}`).join(" ")}`
    : step.do;
};
const gap = { section: null, gapPaise: 1 };

describe("S49.5 what the finished pages still need: the 19 cases of the design", () => {
  test.each<[string, Partial<BillState>, string]>([
    ["nothing doubtful", {}, "report"],
    ["second look", { doubtful: [rows] }, "check 1:rows:rows_disagree:a"],
    [
      "rows before totals",
      { doubtful: [totals, rows] },
      "check 1:rows:rows_disagree:a",
    ],
    [
      "totals after rows failed",
      { doubtful: [totals, rows], looks: [look(rows, "check", "failed")] },
      "check 1:totals:total_doubtful:a",
    ],
    [
      "S49.12 one AI: no third look",
      { doubtful: [rows], looks: [look(rows, "check", "read")] },
      "report",
    ],
    [
      "S49.12 two AIs: third look",
      {
        secondReader: "other",
        doubtful: [rows],
        looks: [look(rows, "check", "read")],
      },
      "again 1:rows:rows_disagree:a",
    ],
    [
      "third look used",
      {
        secondReader: "other",
        doubtful: [rows],
        looks: [look(rows, "check", "read"), look(rows, "again", "read")],
      },
      "report",
    ],
    [
      "S50.3 failed second look has no third",
      {
        secondReader: "other",
        doubtful: [rows],
        looks: [look(rows, "check", "failed")],
      },
      "report",
    ],
    [
      "S50.1 reload while sent",
      { doubtful: [rows], looks: [look(rows, "check", "sent")] },
      "check 1:rows:rows_disagree:a",
    ],
    [
      "only the new item is asked",
      {
        doubtful: [target("rows", "rows_disagree", ["a", "b"])],
        looks: [look(rows, "check", "read")],
      },
      "check 1:rows:rows_disagree:b",
    ],
    ["confirm", { toConfirm: [sure] }, "again 1:rows:confirm:a"],
    [
      "confirm waits for doubts",
      { doubtful: [totals], toConfirm: [sure] },
      "check 1:totals:total_doubtful:a",
    ],
    [
      "confirm after a third look",
      {
        secondReader: "other",
        toConfirm: [sure],
        looks: [look(rows, "again", "read")],
      },
      "again 1:rows:confirm:a",
    ],
    [
      "confirm used",
      { toConfirm: [sure], looks: [look(sure, "again", "read")] },
      "report",
    ],
    [
      "confirm on a page AI never saw, no looks left",
      {
        looksLeft: 0,
        pages: [{ page: 1, ai: "ready", asked: false }],
        toConfirm: [sure],
      },
      "again 1:rows:confirm:a",
    ],
    ["S50.5 no looks left", { looksLeft: 0, doubtful: [rows] }, "report"],
    [
      "S50.2 AI unavailable",
      {
        pages: [{ page: 1, ai: "unavailable", asked: true }],
        doubtful: [rows],
      },
      "report",
    ],
    ["page question first", { pageGap: gap, doubtful: [rows] }, "ask_pages"],
    ["page question once", { pageGap: gap, askedPages: true }, "report"],
  ])("%s", (_, state, answer) => {
    expect(say(bill(state))).toBe(answer);
  });
});

test("S49.5 10,000 random bills: no item is sent twice, no look is overspent, and every bill ends", () => {
  let seed = 7;
  const random = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
  const chance = (part: number) => random() < part;
  const pick = <T>(all: readonly T[]) =>
    all[Math.floor(random() * all.length)]!;
  const wrong = { repeat: 0, overspent: 0, endless: 0, open: 0, third: 0 };
  let sent = 0;
  for (let i = 0; i < 10_000; i++) {
    const s = bill({
      pages: [1, 2].map((page) => ({ page, ai: "ready", asked: chance(0.8) })),
      looksLeft: pick([0, 1, 2, 4]),
      secondReader: pick(["same", "other"]),
      pageGap: chance(0.1) ? gap : null,
    });
    for (const page of [1, 2]) {
      const add = (part: number, to: LookTarget[], one: LookTarget) => {
        if (chance(part)) to.push({ ...one, page });
      };
      add(0.6, s.doubtful, { ...rows, ids: pick([["a"], ["a", "b"]]) });
      add(0.3, s.doubtful, target("totals", "total_doubtful", ["t"]));
      add(0.2, s.doubtful, target("dates", "dates_doubtful", ["d"]));
      add(0.3, s.toConfirm, target("rows", "confirm", ["c"]));
    }
    const done = new Set<string>();
    const isDone = (look: string, of: LookTarget, id: string) =>
      done.has([look, of.page, of.want, of.why === "confirm", id].join());
    let turn = 0;
    for (; turn < 60; turn++) {
      const step = nextStep(s);
      if (step.do === "ask_pages") {
        s.askedPages = true;
        continue;
      }
      if (step.do === "report") {
        const down = s.pages.filter(({ ai }) => ai !== "ready");
        if (down.length) {
          // The family taps "Try again", or leaves it.
          for (const page of down) page.ai = "ready";
          if (chance(0.5)) continue;
          break;
        }
        if (
          s.looksLeft > 0 &&
          s.doubtful.some((one) =>
            one.ids.some((id) => !isDone("check", one, id)),
          )
        )
          wrong.open++;
        break;
      }
      const [first] = step.targets;
      const page = s.pages.find((one) => one.page === first!.page)!;
      sent++;
      if (page.asked && s.looksLeft <= 0) wrong.overspent++;
      // Busy: nothing is stored.
      if (chance(0.15)) {
        page.ai = "unavailable";
        continue;
      }
      if (page.asked) s.looksLeft--;
      page.asked = true;
      s.looks = s.looks.filter(({ state }) => state !== "sent");
      // A reload before the answer is there.
      if (chance(0.1)) {
        s.looks.push(look(first!, step.look, "sent"));
        continue;
      }
      for (const id of first!.ids) {
        if (isDone(step.look, first!, id)) wrong.repeat++;
        done.add(
          [
            step.look,
            first!.page,
            first!.want,
            first!.why === "confirm",
            id,
          ].join(),
        );
        if (
          step.look === "again" &&
          first!.why !== "confirm" &&
          (s.secondReader !== "other" || !isDone("check", first!, id))
        )
          wrong.third++;
      }
      const isRead = chance(0.8);
      s.looks.push(look(first!, step.look, isRead ? "read" : "failed"));
      if (isRead && chance(0.6))
        s.doubtful = s.doubtful
          .map((one) =>
            one.page === first!.page && one.want === first!.want
              ? {
                  ...one,
                  ids: one.ids.filter((id) => !first!.ids.includes(id)),
                }
              : one,
          )
          .filter(({ ids }) => ids.length);
    }
    if (turn >= 60) wrong.endless++;
  }
  expect(sent).toBeGreaterThan(10_000);
  expect(wrong).toEqual({
    repeat: 0,
    overspent: 0,
    endless: 0,
    open: 0,
    third: 0,
  });
});
