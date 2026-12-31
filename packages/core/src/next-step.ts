import type { LookTarget } from "./reading";

// Decides what the finished pages still need, for the whole bill. nextReading decides how one page is read, and the two
// never overlap: a page that the phone read has its cut-outs from there, and only an amount that began to wait after them is
// asked about here. Nothing else starts a second or third look.

export type LookState = LookTarget & {
  look: "check" | "again";
  state: "sent" | "read" | "failed";
};

export type BillState = {
  pages: { page: number; ai: "ready" | "unavailable"; asked: boolean }[];
  looksLeft: number;
  secondReader: "same" | "other";
  /** What is still doubtful on pages that AI read whole, and amounts that wait for AI after the cut-outs of a page. */
  doubtful: LookTarget[];
  /** Amounts that AI has to read once more before a point is shown. */
  toConfirm: LookTarget[];
  looks: LookState[];
  /** A page seems to be missing. F4 asks about it, and until then this is null. */
  pageGap: { section: string | null; gapPaise: number } | null;
  askedPages: boolean;
};

export type NextStep =
  | { do: "look"; look: "check" | "again"; targets: LookTarget[] }
  | { do: "ask_pages"; section: string | null; gapPaise: number }
  | { do: "report" };

type Looks = { look: "check" | "again"; targets: LookTarget[] };

/** Every look that is still to come, in the order in which they are sent. */
export function looksToCome(s: BillState): Looks[] {
  const canAsk = (page: number) => {
    const { ai, asked } = s.pages.find((one) => one.page === page)!;
    return ai === "ready" && (!asked || s.looksLeft > 0);
  };
  /** How this look ended for this item, if it was tried. */
  const past = (target: LookTarget, look: "check" | "again", id: string) =>
    s.looks.find(
      (one) =>
        one.page === target.page &&
        one.want === target.want &&
        one.look === look &&
        (one.why === "confirm") === (target.why === "confirm") &&
        one.ids.includes(id),
    )?.state;
  const open = (look: "check" | "again", list: LookTarget[]) =>
    list
      .map((target) => ({
        ...target,
        ids: target.ids.filter(
          (id) => !["read", "failed"].includes(past(target, look, id) ?? ""),
        ),
      }))
      .filter(({ ids, page }) => ids.length > 0 && canAsk(page));
  const seen = (target: LookTarget) => ({
    ...target,
    ids: target.ids.filter((id) => past(target, "check", id) === "read"),
  });

  const all: Looks[] = [];
  // Rows are settled before their totals.
  for (const want of ["rows", "totals", "dates"] as const) {
    const list = s.doubtful.filter((target) => target.want === want);
    all.push({ look: "check", targets: open("check", list) });
    // One AI that looks a third time adds nothing.
    if (s.secondReader === "other")
      all.push({ look: "again", targets: open("again", list.map(seen)) });
  }
  all.push({ look: "again", targets: open("again", s.toConfirm) });
  return all.filter(({ targets }) => targets.length);
}

export function nextStep(s: BillState): NextStep {
  // First, so that no look is spent on a missing page.
  if (s.pageGap && !s.askedPages) return { do: "ask_pages", ...s.pageGap };
  const [first] = looksToCome(s);
  return first ? { do: "look", ...first } : { do: "report" };
}
