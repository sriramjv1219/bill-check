import type { NeedName } from "../photo/needs";
import type { TotalName } from "../schema";
import type { Unconfirmed } from "../photo/judge";

// The words of a bill that was read from photos: the first look, and what could not be confirmed. Those of the approved
// mockup are used as they are. The founder approved the rest on 30 December 2026: see Q1 in docs/features/F5-open-questions.md.

export const secondLook = {
  reading: "Reading some rows again",
  mayChange: "This may change. You do not need to do anything.",
  possible: "Possible points, still being checked",
  noPossible: "No possible points so far.",
  tag: "Still being checked",
  still: "Still checking. These points cannot be downloaded yet.",
  finished: "The second look is finished",
  ready: "Your bill check is ready",
  part: "Some of the bill was not checked. See below.",
  notNeeded: "No rows needed to be read again.",
  again: "We read the doubtful rows again.",
  open: "See the bill check",
  failed: {
    heading: "Some rows could not be checked",
    text: "The AI service did not finish reading them again.",
    points: "The breakdown and the points below do not depend on those rows.",
    noPoints:
      "The breakdown is shown below. No points are shown until the check is finished.",
  },
  notFinished: "We could not finish checking the photos",
  fromPhotos:
    'This bill was read from photos, so every point says "Worth asking".',
  // F5 Q1: approved by the founder on 30 December 2026.
  someFromPhotos:
    'Some pages of this bill were read from photos. Points from those pages say "Worth asking".',
  // The approved sentence goes on with ", the letters and the summary". F6 brings that back.
  leftOut: "These are left out of the points above.",
  workedOut: "Worked out from the other figures",
  readTwice: "One row here was read twice, so it is counted once.",
};

const figures: Record<NeedName, string> = {
  text: "description",
  qty: "quantity",
  rate: "rate",
  mrp: "MRP",
  discount: "discount",
  tax: "tax",
  amount: "amount",
  from: "date",
  to: "date",
  percent: "discount",
  row: "row",
  total: "total",
  stay: "stay dates",
};
const totals: Record<NonNullable<Unconfirmed["total"]>, string> = {
  subtotal: "subtotal",
  gross: "total",
  discount: "discount",
  tax: "tax",
  roundOff: "round-off",
  net: "amount to pay",
  credited: "advance",
  receipt: "advance receipt",
  balance: "balance",
};

/** Why a possible point is left out. It names a place, and never an amount. */
export function sayUnconfirmed({ what, page, row, total }: Unconfirmed) {
  if (what === "stay")
    return `We could not read the stay dates on page ${page} clearly, so we left out what depends on them.`;
  const place = !row
    ? `page ${page}`
    : row.serial === null
      ? `page ${page}, line ${row.at}`
      : `page ${page}, row ${row.serial}`;
  if (what === "slip" || what === "row")
    return `We could not be sure of the figures on ${place}, so we left it out.`;
  const name = total && !row ? totals[total] : figures[what];
  return `We could not read the ${name} on ${place} clearly, so we left it out.`;
}

const weRead = (read: string | null) =>
  read === null ? "We could not read it." : `We read ${read}.`;

export const saySecondLook = {
  done: (done: number, all: number) => `${done} of ${all} done.`,
  notConfirmed: (n: number) => `What we could not confirm (${n})`,
  /** Null if nothing was read there. */
  workedOut: (figure: string, read: string | null) =>
    `${figure} worked out from the total. ${weRead(read)}`,
  /** The same for a total that a point is about. */
  totalWorkedOut: (name: TotalName, read: string | null) =>
    `${totals[name][0]!.toUpperCase()}${totals[name].slice(1)}: ${secondLook.workedOut.toLowerCase()}. ${weRead(read)}`,
  weRead,
};
