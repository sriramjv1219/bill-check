// Every sentence about page problems (F4). Apart from the rest of the wording, so that only the screens of a check
// load them.

import { capital, pages } from "./index";

export const pageProblems = {
  twoBills: "We found two bills. Which one should we check?",
  oneAtATime:
    "We check one bill at a time. You can check the other one afterwards.",
  oneBill: "These are one bill",
  whichToKeep: "Which one should we keep?",
  different: "They are different pages",
  canAdd:
    "You can add it now. If you do not have it, we will check the other pages and tell you what we could not check.",
  canAddSeveral:
    "You can add them now. If you do not have them, we will check the other pages and tell you what we could not check.",
  noPage: "I do not have it",
  noPages: "I do not have them",
  addThePage: "Add the page",
  whichFirst: "Which page comes first?",
  noNumbers:
    "These two pages have no page numbers, and we could not tell their order.",
  thisOne: "This one",
  summaryHeading: "This looks like a summary bill",
  summary:
    "It shows totals for each section, but not the items, quantities or rates. There is not enough here to check line by line.",
  askForItemised:
    "Hospitals can give an itemised bill. It lists every charge on its own line. We have a short letter you can use to ask for one.",
  haveItemised: "I have the itemised bill",
  without: "Continue without it",
  notABill:
    "It may be a prescription or a report. We can only check hospital bills.",
  keepIt: "Keep it",
  everyPage: "Is every page of the bill here?",
  totalHigher:
    "The total is higher than the lines we found. A page may be missing.",
  yes: "Yes, every page is here",
  no: "No, let me add a page",
  notSure: "I am not sure",
  addEveryPage: "Add every page of the bill",
} as const;

export const sayPages = {
  pageList: (...numbers: number[]) => capital(pages(numbers)),
  looksTheSame: (first: number, second: number) =>
    `Pages ${first} and ${second} look the same`,
  keepPage: (page: number) => `Keep page ${page}`,
  seemsMissing: (...numbers: number[]) =>
    `${capital(pages(numbers))} ${numbers.length === 1 ? "seems" : "seem"} to be missing`,
  missingAfter: (page: number) =>
    `A page seems to be missing after page ${page}`,
  /** What the printed numbers show. "of" is left out if the bill does not print it. */
  billSaysNext: (page: number, of: number | null, next: number) =>
    of === null
      ? `The bill says "Page ${page}", and the next page we have says "Page ${next}".`
      : `The bill says "Page ${page} of ${of}", and the next page we have is page ${next}.`,
  billSaysFirst: (page: number, of: number | null, ...missing: number[]) =>
    `The bill says "Page ${page}${of === null ? "" : ` of ${of}`}", and we do not have ${pages(missing)}.`,
  billSaysLast: (page: number, of: number) =>
    `The bill says "Page ${page} of ${of}", and it is the last page we have.`,
  /** F4 Q17: in place of the three above, if a page that was added could not be read. */
  billSaysUnread: (page: number, of: number | null, ...missing: number[]) =>
    `The bill says "Page ${page}${of === null ? "" : ` of ${of}`}". We could not read every page you added. If you added ${pages(missing)}, add ${missing.length === 1 ? "a clearer photo of it" : "clearer photos of them"}.`,
  rowsGo: (last: number, next: number) =>
    `The rows go from ${last} to ${next}, so some rows are not here.`,
  addPages: (...numbers: number[]) => `Add ${pages(numbers)}`,
  notABill: (page: number) => `Page ${page} does not look like a bill`,
  removePage: (page: number) => `Remove page ${page}`,
};
