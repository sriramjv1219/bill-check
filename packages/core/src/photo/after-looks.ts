import { looksToCome, type BillState } from "../next-step";
import type { Reading } from "../device-reading/ladder";
import {
  nextFor,
  type BillRecord,
  type LookTarget,
  type PageRecord,
} from "../reading";
import { stay } from "./evidence";
import type { Judged } from "./judge";

// How far the second looks are, for the loop that sends them and for the screens that tell about them.

/** What nextStep has to know of the bill. */
export function billStateOf(
  { noHelp, extraLooks, looksUsed, secondReader, looks }: BillRecord,
  pages: PageRecord[],
  { evidence }: Pick<Judged, "evidence">,
): BillState {
  return {
    pages: pages.map(({ reserved, asked, leftOut }, i) => ({
      page: i + 1,
      ai:
        leftOut || (noHelp && (noHelp.all || !reserved))
          ? "unavailable"
          : "ready",
      asked,
    })),
    looksLeft: extraLooks - looksUsed,
    secondReader: secondReader ?? "same",
    doubtful: evidence.doubtful,
    toConfirm: evidence.toConfirm,
    looks: [
      ...(looks ?? []),
      // What a cut-out answered before the whole page was read is not asked in the same way again.
      ...pages.flatMap(({ crops = [] }, i) =>
        crops.map((crop) => ({
          ...{ page: i + 1, want: crop.want, why: crop.why, ids: crop.ids },
          look: "check" as const,
          state: crop.page ? ("read" as const) : ("failed" as const),
        })),
      ),
    ],
    // F4 asks about missing pages.
    pageGap: null,
    askedPages: false,
  };
}

type Cut = Extract<Reading, { do: "ai" }>;

/** Everything that is asked about next: the cut-outs of nextReading, then the looks of nextStep. */
export function looksWanted(
  bill: BillRecord,
  pages: PageRecord[],
  judged: Pick<Judged, "evidence">,
) {
  const cuts = pages.flatMap((page, index): { index: number; next: Cut }[] => {
    if (page.leftOut) return [];
    const doubts = judged.evidence.pages.get(index + 1);
    const next = nextFor(bill, { ...page, doubts }, index + 1);
    return next.do === "ai" && next.step === "O2" ? [{ index, next }] : [];
  });
  const looks = looksToCome(billStateOf(bill, pages, judged));
  const targets = [
    ...cuts.flatMap(({ index, next }) =>
      next.targets.map((target): LookTarget => ({
        ...target,
        page: index + 1,
      })),
    ),
    ...looks.flatMap(({ targets }) => targets),
  ];
  return { cuts, looks, targets };
}

/** One name for each row, total and pair of dates. */
export const namesOf = (
  targets: Pick<LookTarget, "page" | "want" | "ids">[],
): string[] =>
  targets.flatMap(({ page, want, ids }) =>
    ids.map((id) => `${page} ${want} ${id}`),
  );

/** Every row, total and pair of dates that was asked about so far. */
export const askedSoFar = ({ looks = [] }: BillRecord, pages: PageRecord[]) =>
  namesOf([
    ...looks,
    ...pages.flatMap(({ crops = [] }, i) =>
      crops.map((crop) => ({ ...crop, page: i + 1 })),
    ),
  ]);

/** "2 of 7 done", or null if nothing is still to come. */
export function lookProgress(
  bill: BillRecord,
  pages: PageRecord[],
  judged: Pick<Judged, "evidence">,
): { done: number; all: number } | null {
  const open = new Set(namesOf(looksWanted(bill, pages, judged).targets));
  if (!open.size) return null;
  const { size } = new Set([...askedSoFar(bill, pages), ...open]);
  return { done: size - open.size, all: size };
}

export type AfterLooks = {
  /** Something was looked at again, or it was tried. */
  asked: boolean;
  /** A look ended without an answer. */
  failed: boolean;
  /** Something would have to be looked at again, and nobody could be asked. */
  open: boolean;
  /** Asking once more can help. Not if the bill has used all its looks. */
  canRetry: boolean;
};

/** The page can be asked about once more. A reading of the whole page that AI could not give is given up. */
const canAskAgain = (
  { extraLooks, looksUsed }: BillRecord,
  { asked, leftOut, results: { O3 } }: PageRecord,
) =>
  !leftOut &&
  (!O3 || O3.ok || O3.error === "BAD_READING") &&
  // The first look of a page is no extra one.
  (!asked || looksUsed < extraLooks);

export function afterLooks(
  bill: BillRecord,
  pages: PageRecord[],
  { seen, evidence }: Pick<Judged, "evidence" | "seen">,
): AfterLooks {
  const crops = pages.flatMap(({ crops = [] }, i) =>
    crops.map((crop) => ({ ...crop, number: i + 1, isFailed: !crop.page })),
  );
  const looks = (bill.looks ?? [])
    .filter(({ state }) => state !== "sent")
    .map((look) => ({
      ...look,
      number: look.page,
      isFailed: look.state === "failed",
    }));
  const rows = new Map(
    (seen ?? []).flatMap(({ rows }) => rows.map((row) => [row.id, row])),
  );
  const known = new Set([
    ...rows.keys(),
    ...(seen ?? []).flatMap(({ totals }) => totals.map(({ id }) => id)),
    stay,
  ]);
  /** Since then the family set it right, or another figure proved it. */
  const isSettled = (id: string, why: LookTarget["why"]) =>
    why === "confirm"
      ? !!rows.get(id)?.fixed
      : known.has(id) && !evidence.unsettled.has(id);
  const failed = [...crops, ...looks].filter(
    ({ isFailed, ids, why }) =>
      isFailed && !ids.every((id) => isSettled(id, why)),
  );
  // As if AI was there for every page, and never at a limit.
  const state = billStateOf(bill, pages, { evidence });
  const wanted = looksToCome({
    ...state,
    looksLeft: Infinity,
    pages: state.pages.map((page, i) => ({
      ...page,
      ai: pages[i]!.leftOut ? "unavailable" : "ready",
    })),
  }).flatMap(({ targets }) => targets.map(({ page }) => page));
  const cuts = pages.flatMap(({ leftOut, results }, i) =>
    !leftOut && !results.O2 && evidence.pages.get(i + 1)?.targets.length
      ? [i + 1]
      : [],
  );
  const open = [...cuts, ...wanted];
  return {
    asked: crops.length + looks.length > 0,
    failed: failed.length > 0,
    open: open.length > 0,
    canRetry: [...open, ...failed.map(({ number }) => number)].some((number) =>
      canAskAgain(bill, pages[number - 1]!),
    ),
  };
}
