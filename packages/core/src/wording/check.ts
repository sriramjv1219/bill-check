// The words of the "Bill check" screens. Those of the approved mockup are used as they are. The rest are drafts: see
// Q19 in docs/features/F3-open-questions.md. What a point says is in points.ts.

import type { CheckId, FindingClass, Reason } from "../checks/types";
import type { EditField } from "../correction";

const some = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export const checkScreen = {
  none: "We found nothing to question in the checks we could run",
  nonePart: "We found nothing to question in the part we could check",
  notConfirm: "This does not confirm that every charge is correct.",
  totalAtStake: "Amount in question, each rupee counted once",
  atStake: "Amount in question",
  others: "Other points",
  more: "More about this bill",
  classes: {
    likely_error: "Likely error",
    worth_asking: "Worth asking",
  } satisfies Record<FindingClass, string>,
  complex: "Complex",
  why: "Why we noticed it",
  ask: "What you can ask",
  paper: "Paper to ask for",
  who: "Who to ask",
  fromBill: "From your bill",
  lineDates: (from: string, to: string | null) =>
    to === null || to === from ? from : `${from} to ${to}`,
  lineMrp: (mrp: string) => `MRP ${mrp}`,
  marks: "Would you like to ask about this?",
  willAsk: "Will ask",
  notPursuing: "Not pursuing",
  correct: "Correct this line",
  correctShort: "Correct",
  correctedByYou: "corrected by you",
  backToPoints: "Back to all points",
  backToCheck: "Back to the bill check",
  seeLines: "See every line of the bill",
  linesNote:
    "You can correct a line if you want to. You do not have to check anything.",
  tryAgain: "Try again",
  addPages: "Add more pages",
  /** For a bill that is not checked, such as one with photos. */
  correctOnly: "Change only what we misread.",
  saveOnly: "Save",
  correctText:
    'Change only what we misread. We will run the checks again. A point based on your change will say "Worth asking".',
  fields: {
    text: "Item",
    qty: "Quantity",
    rate: "Rate in ₹",
    amount: "Amount in ₹",
  } satisfies Record<EditField, string>,
  problems: {
    text: "Please enter the name of the item.",
    qty: "Please enter the quantity as a number.",
    rate: "Please enter the rate as a number.",
    amount: "Please enter the amount as a number.",
  } satisfies Record<EditField, string>,
  save: "Save and check again",
  cancel: "Cancel",
  /** The parts of the final figures that CAL-07 names. */
  finalParts: {
    "Amount to pay": "Amount to pay",
    Balance: "Balance",
  } as Partial<Record<string, string>>,
  /** A point about a total has no item to be named after. */
  totalTitles: {
    "CAL-02": "A subtotal",
    "CAL-03": "The total of the bill",
    "CAL-04": "The discount",
    "CAL-06": "The advance",
    "CAL-07": "The final figures",
  } as Partial<Record<CheckId, string>>,
  checkNames: {
    "CAL-01": "Quantity × rate on each line",
    "CAL-02": "Section subtotals",
    "CAL-03": "Total of the bill",
    "CAL-04": "Discount",
    "CAL-06": "Advances taken off",
    "CAL-07": "Amount to pay and balance",
    "RX-01": "Medicine rates against the MRP",
    "CON-04": "Rates of items against the MRP",
    "LOS-01": "Room days against the stay",
    "LOS-03": "Dates of charges",
    "RM-02": "Room rate changes",
    "ROOM-OVERLAP": "Two rooms on one day",
    "DAILY-EXCESS": "Daily charges against the stay",
    "DUP-01": "Charges that appear twice",
    "RX-03": "One medicine at two rates",
    UNEXPLAINED: "Charges with no detail",
  } satisfies Record<CheckId, string>,
  reasons: {
    missing_page: "A page of the bill is missing or was not read.",
    pages_unproven: "We could not tell whether every page of the bill is here.",
    not_printed: "The bill does not print a figure that this needs.",
    room_not_named: "The bill does not say which room a charge is for.",
    unread_row: "A row could not be read.",
    dates_unknown: "The dates that this needs could not be read from the bill.",
    part_discount: "A discount covers only part of the bill.",
    hours: "The charge is counted in hours or part days, not whole days.",
    figure_not_read: "A figure that this needs could not be read.",
    // F5 Q1: approved by the founder on 30 December 2026.
    unplaced_figure: "A figure on the row belongs to no column that we know.",
    nested_subtotals: "The subtotals on this bill stand inside one another.",
    payments_unclear:
      "The payments on the bill could not be added up for certain.",
    totals_unclear: "The totals on the bill can be read in more than one way.",
    repeated_page:
      "Two pages have the same rows. One page may have been added twice.",
    switched_off: "This check is switched off at present.",
  } satisfies Record<Reason, string>,
};

/** The sentences with blanks. */
export const sayCheck = {
  points: (n: number) => `${some(n, "point")} you may want to ask about`,
  top: (n: number) =>
    n === 1 ? "Top thing to do now" : `Top ${n} things to do now`,
  notChecked: (n: number) => `What we could not check (${n})`,
  same: (n: number, places: string) =>
    `The same applies to ${n} more: ${places}.`,
  section: (name: string) => `Section: ${name}`,
  where: (places: string) => `On: ${places}`,
  correctRow: (row: number) => `Correct row ${row}`,
  correctLine: (line: number) => `Correct line ${line}`,
  version: (check: string, version: number) =>
    `Check ${check}, rules version ${version}`,
};
