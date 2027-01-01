// The words of the four papers and of the screens around them. Those of the approved mockup and design are used as they
// are. The rest are drafts: see Q1 in docs/features/F6-open-questions.md.

import type { Moment } from "./moments";
import { paperLinks } from "./paper-links";

const some = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export const paperWords = {
  choose: {
    open: paperLinks.choose,
    heading: "What would you like to ask about?",
    text: 'Only the points you mark "Will ask" go into the query letter. It is your choice.',
    done: paperLinks.papers,
  },
  papers: {
    heading: "Your papers for the hospital",
    next: {
      stay: "You can ask these questions now, before the final bill is prepared. Check the final bill again when you receive it.",
      discharge:
        "Show the one-page summary at the billing desk. It has up to five questions, with page and row numbers.",
      paid: "Send the query letter to the hospital's billing department, and keep a copy.",
    } satisfies Record<Moment, string>,
    open: "Open",
    download: "Download",
    onPhone: "Files are made on your phone. They are not sent to us.",
    finish: "I am done with this bill",
    back: "Back to papers",
    about: {
      summary: "One page to show at the counter",
      item: "Asks for every charge, with quantity and rate",
      report: "Everything we found, for your own records",
    },
  },
  names: {
    summary: "Billing Desk Summary",
    query: "Query letter",
    item: "Itemised bill request",
    report: "Full report",
  },
  letter: {
    edit: "You can change any words. Fill in the blank lines after you download it.",
    label: "Letter",
    printed: "Printed at the bottom of the letter",
    keep: "Keep my letter",
    fresh: "Make a new letter",
    changed: {
      query: {
        heading: "Your points have changed",
        text: "Your edited letter still has the earlier questions.",
      },
      item: {
        heading: "The bill details have changed",
        text: "Your edited letter still has the earlier details.",
      },
    },
    none: {
      heading: "No questions chosen yet",
      text: 'Mark at least one point "Will ask" to create this letter.',
    },
    request: paperLinks.request,
    summaryBill: "We have a short letter you can use to ask for one.",
  },
  text: {
    to: "To: The Billing Department",
    hospital: "Hospital",
    stay: "Stay",
    patient: "Patient name",
    number: "Hospital number",
    bill: "Bill number",
    greeting: "Dear Sir or Madam,",
    thanks: "Thank you for your help.",
    sign: ["Name", "Phone", "Date"],
    item: [
      "Please share an itemised bill for this stay. For each charge, please include:",
      "- the item and date\n- quantity and rate\n- MRP and batch number, for medicines and consumables",
      "This will help us understand the bill.",
    ],
    query:
      "Thank you for the care given. We are reading the bill and would like your help with these points.",
    closing:
      "If any of these entries need correcting, please share a revised bill and let us know about any refund due. Otherwise, please help us understand the charge.",
  },
  disclaimers: {
    query:
      "These are questions, not conclusions. This letter is not medical, legal or financial advice.",
    item: "This letter is not medical, legal or financial advice.",
  },
  summary: {
    points: "Points we would like help with",
    none: "No points to ask about.",
    closing: "These are questions, not conclusions. Thank you for your help.",
    more: "More points are in the full report.",
    byHand:
      "Fill in the blank lines by hand. We never ask for or keep these details.",
  },
  report: {
    parts: [
      "1. Summary",
      "2. Where the money went",
      "3. Points to ask about",
      "4. Every line",
      "5. Checks",
      "6. Next steps",
      "7. Notes and versions",
    ],
    limitsHeading: "Limits of this report.",
    limits:
      "A computer read this bill and may have misread it. The points are questions, not conclusions. This is not medical, legal or financial advice.",
    ran: "Checks we ran",
    notDone: "Not completed",
    totalPageNotRead: "The page with the bill's own total was not read.",
    totalNotRead: "The bill's own total was not read.",
    missing: "A page of the bill is missing.",
    readBy: {
      phone: "Read on your phone.",
      rows: "Read on your phone, with help from an AI service for some rows.",
      pages: "Read on your phone, with help from an AI service.",
      ai: "Read by an AI service.",
    },
    made: "Made on your phone.",
  },
  leaving: {
    heading: "Before you go",
    downloaded: "You have downloaded at least one paper.",
    nothing: "You have not downloaded anything",
    erased: "The bill and papers are erased when you finish.",
    go: paperLinks.goToPapers,
    finish: "Finish and erase the bill",
  },
  finished: {
    heading: "Finished. The bill is erased from this phone",
    papers: "Papers you downloaded are still on your phone.",
    noCopy: "We did not keep a copy.",
    strength: "We wish your family strength.",
    hope: "We hope this helped.",
    again: "Check another bill",
  },
  pdf: {
    failed: "We could not make the PDF. Please try again.",
    characters:
      'Some letters or signs cannot be shown in the PDF. They will appear as "?".',
  },
} as const;

export const sayPapers = {
  willAsk: (n: number) => `${n} marked "Will ask"`,
  asked: (n: number) => `${some(n, "question")} you marked "Will ask"`,
  stay: (from: string, to: string) => `${from} to ${to}`,
  amount: (amount: string) => `Amount: ${amount}`,
  paper: (paper: string) => `Paper that would help: ${paper}.`,
  totals: (points: number, amount: string | null) =>
    `${some(points, "point")} to ask about${amount ? `, ${amount} in question` : ""}.`,
  evidence: (amount: string | null, paper: string) =>
    `${amount ? `Amount: ${amount}. ` : ""}Paper to ask for: ${paper}.`,
  versions: (rules: number, items: number) =>
    `Rules version ${rules}. Item list version ${items}.`,
  word: (word: string) =>
    `You may want to change the word "${word}". A neutral question is easier for staff to answer.`,
  /** For a point of so many rows that they cannot all be named on one page. */
  sameMore: (rows: number) => `The same applies to ${rows} more rows.`,
  failed: (page: number) => `Page ${page} could not be read.`,
  partly: (page: number) => `Only part of page ${page} was read.`,
  notSent: (page: number) =>
    `Page ${page} was not read, because AI help was not available.`,
  stopped: (page: number) =>
    `Page ${page} was not read: you stopped before it was read.`,
  skipped: (page: number) =>
    `Page ${page} was left out: you went on without it.`,
};
