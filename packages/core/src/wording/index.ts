import type { Category } from "../categories";

// Every sentence a family can read. Approved wording only: ask before adding or changing one.
export const wording = {
  appName: "Bill Check",
  appDescription: "Check a hospital bill, line by line",
  close: "Close",
  back: "Back",
  menu: {
    title: "Menu",
    howThisWorks: {
      title: "How this works",
      text: "Your phone reads the bill. An AI service helps with parts your phone cannot read clearly. Fixed rules, not AI, run 16 checks and choose the wording. Points are questions for the hospital, not conclusions.",
    },
  },
  discard: {
    action: "Discard everything",
    question: "Discard everything?",
    warning:
      "This erases the bill, your answers and any papers you have not downloaded. It cannot be undone.",
    keep: "Keep going",
  },
  progress: {
    steps: 5,
    before: "Step 1 of 5: Before you start",
    upload: "Step 2 of 5: Add the bill",
    check: "Step 3 of 5: Check",
  },
  start: {
    heading: "Understand a hospital bill, one line at a time",
    intro:
      "Add photos or a PDF of the bill. We read the lines, show where the money went, and suggest polite questions for the hospital.",
    points: [
      "Free, with no sign-up",
      "No name or phone number asked",
      "Your phone reads the bill first. An AI service helps only with pages or rows your phone cannot read clearly",
      "We never keep the pages on a server",
      "Your phone's copy is erased when you finish",
    ],
    limitsHeading: "What this does not do",
    limits:
      "It does not give medical or legal advice, and it cannot prove that a bill is right or wrong. It does not contact the hospital.",
    begin: "Check a bill",
  },
  consent: {
    heading: "Before you add the bill",
    handlingHeading: "What happens to the bill",
    handling: [
      "Your phone reads the bill first. For photos, it may first download about 20 MB of reading tools. This uses your mobile data if you are not on Wi-Fi.",
      "If your phone cannot read something clearly, that page or part of it is sent through Vercel to an AI service on Amazon Web Services (AWS). This can be the whole bill.",
      "What is sent can include names and medical details printed there.",
      "The AI and all storage are in India. A page may briefly pass through another country on the way.",
      "We never keep the page itself on a server, and the AI service is set up not to keep it. Your phone keeps a locked copy until you finish.",
      "You can erase everything at any time from the Menu.",
      "At the end, we will ask separately if we may save a copy without names in our database in India. You can say no and still get your full report.",
    ],
    limitsHeading: "Good to know",
    limits:
      "We can misread a bill, and some checks may not be possible. A question from us does not mean the hospital made a mistake.",
    question: "Whose bill is this?",
    relationships: {
      self: "Mine. I am the patient",
      minor: "A child's. I am the parent or guardian of a patient under 18",
      adult: "Another adult's. I have their permission or authority",
      passed:
        "A family member who has passed away. I am settling the bill for the family",
    },
    guardian: "I confirm that I am this child's parent or legal guardian.",
    agreement:
      "I agree that the bill can be read as described above, so that it can be checked.",
    agree: "Agree and continue",
    decline: "I do not agree",
    problems: {
      relationship: "Please choose whose bill this is.",
      guardian: "Please confirm that you are the parent or guardian.",
      agreement: 'Please tick the box to agree, or choose "I do not agree".',
      lock: "This browser cannot keep the bill locked on your phone, so we have not started. Please try another browser.",
    },
  },
  declined: {
    heading: "That is fine. Nothing was sent",
    stopped:
      "We cannot read a bill without your agreement, so the check stops here. Nothing was uploaded or kept.",
    ask: {
      before: "You can still ask the hospital for an ",
      after: ". It lists every charge on its own line.",
    },
    readAgain: "Read the notice again",
    back: "Back to start",
  },
  moment: {
    heading: "Where are things with the bill?",
    headingAfterDeath:
      "We are sorry for your loss. Where are things with the bill?",
    effect:
      "This only changes the wording and next steps. The checks are the same.",
    choices: {
      stay: "Still in hospital",
      discharge: "At discharge",
      paid: "Already paid",
    },
  },
  upload: {
    heading: "Add every page of the bill",
    takePhotos: "Take photos",
    choosePhotos: "Choose photos",
    choosePdf: "Choose a PDF",
    limits:
      "Photos, screenshots, scans and PDFs. Up to 20 files, 25 MB each and 60 pages in all.",
    tips: {
      title: "Tips for clear photos",
      list: [
        "Lay the page flat, in good light.",
        "Keep all four edges in the picture.",
        "Take one page in each photo.",
      ],
    },
    whatsApp: {
      title: "The bill is on WhatsApp",
      text: "Open the photo or PDF in WhatsApp, save it to your phone, then come back and choose it here.",
    },
    adding: "Adding your pages. Please wait.",
    refused: {
      open: "We could not open this file. You can add photos or screenshots of the bill instead.",
      files: "You can add up to 20 files. We did not add the extra ones.",
      size: "This file is larger than 25 MB. Please add a smaller one, or a screenshot.",
      pages: "You can add up to 60 pages. We did not add this file.",
      pixels:
        "This photo is too large to open. Please add a smaller one, or a screenshot.",
      kind: "We can read only photos and PDFs. Please add one of those.",
      space: "There is not enough space on your phone to add this page.",
      failed: "Something went wrong. Please try again.",
    },
    remove: "Remove",
    none: "Add at least one page to continue.",
    read: "Read my bill",
  },
  reading: {
    heading: "Reading your bill",
    tools: "Reading tools",
    long: "This can take a few minutes. You can leave this page open.",
    longer: "This is taking longer than usual.",
    stop: "Stop and see what we have",
    helps: "An AI service is helping to read this bill.",
    signal: {
      heading: "The signal dropped",
      again: "Try again",
      without: "Continue without it",
    },
    download: {
      text: "The AI service is not available right now. Your phone can read this bill itself, but it needs to download about 20 MB first. This uses your mobile data.",
      agree: "Download and read",
      without: "Continue without it",
    },
    page: {
      read: "✓ Read",
      reading: "Reading",
      waiting: "Waiting",
      needsHelp: "Needs AI help",
      helping: "AI is helping",
      noSignal: "Waiting for signal",
      notRead: "Not read",
    },
  },
  nothingRead: {
    heading: "We could not read this bill today",
    calm: "This does not mean anything is wrong with the bill.",
    ask: {
      before: "You can try again later, or ask the hospital for an ",
      after: ".",
    },
    back: "Back to my pages",
  },
  /** F4: the questions about the pages. F4 Q1: assumed, the ones that the mockup does not have. */
  pageProblems: {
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
      "Hospitals can give an itemised bill. It lists every charge on its own line. You can ask the billing desk for one.",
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
  },
  firstLook: {
    heading: "First look at your bill",
    notChecked: {
      heading: "Part of the bill was not checked",
      day: "The AI service has reached its limit for today. It is available again after midnight. We have checked everything your phone could read, and listed the rest below.",
      busy: "The AI service is not available right now. We have checked everything your phone could read, and listed the rest below.",
      again: "Try again",
      rest: "Read the remaining pages",
    },
    photos: "Findings from photos are not checked yet.",
    pdf: "This shows what is on the bill. We have not checked it for possible errors yet.",
    pageNotRead: "This page was not read.",
    notRead: "Not read",
    /** A date that the family took out. */
    leftEmpty: "Left empty",
    notClear: "not clear",
    total: "Total on the bill",
    change: "Change the hospital or dates",
    money: {
      heading: "Where the money went",
      categories: {
        room: "Room",
        icu: "ICU",
        nursing: "Nursing",
        diet: "Diet",
        doctor_visits: "Doctor visits",
        surgeon: "Surgeon",
        anaesthesia: "Anaesthesia",
        operation_theatre: "Operation theatre",
        procedures: "Procedures",
        laboratory: "Laboratory",
        imaging: "Imaging",
        medicines: "Medicines",
        consumables: "Consumables",
        implants: "Implants",
        blood: "Blood",
        oxygen_ventilator: "Oxygen and ventilator",
        equipment: "Equipment",
        physiotherapy: "Physiotherapy",
        emergency_ambulance: "Emergency and ambulance",
        package: "Package",
        admin_other: "Administration or other",
      } satisfies Record<Category, string>,
      notItemised: "Not itemised or not read",
      discount: "Discount",
      tax: "Tax",
      roundOff: "Round-off",
      net: "Net total",
      /** After the word "Advance", which is explained. */
      paid: "paid",
      balance: "Balance on the bill",
      refund: "Refund on the bill",
      linesTotal: "Total of the lines read",
      discountInLines:
        "The discounts on the bill are already taken off in these amounts.",
      totalNotRead: "The page with the bill's own total was not read.",
    },
    lines: {
      heading: "Every line of the bill",
      quantity: "quantity",
      rate: "rate",
      amount: "amount",
      regionalHere:
        "One line here is in a regional language. We listed it as not read and left it out.",
      unreadHere:
        "Something here could not be read. We listed it as not read and left it out.",
    },
  },
  stay: {
    heading: "Change the hospital or dates",
    text: "A hospital name you type is never saved by us.",
    hospital: "Hospital",
    admitted: "Admitted",
    discharged: "Discharged",
    problems: {
      hospital: "Please enter the hospital's name.",
      date: "Please enter the full date, or leave it empty.",
      order: "Please enter a discharge date on or after the admission date.",
      future: "Please enter a date that is not after today.",
    },
    save: "Save",
    cancel: "Cancel",
  },
  password: {
    heading: "This PDF needs a password",
    text: "It is often in the message or email that came with the bill. We use it once to open the file, and never keep it.",
    label: "PDF password",
    open: "Open the PDF",
    other: "Use another file",
    wrong: "That password did not open the PDF. Please try again.",
    empty: "Please enter the password.",
  },
  terms: {
    itemisedBill: {
      name: "Itemised bill",
      meaning:
        "A bill that lists every charge on its own line, with quantity and rate.",
    },
    consumables: {
      name: "Consumables",
      meaning:
        "Items used once during care, such as gloves, syringes and dressings.",
    },
    advance: {
      name: "Advance",
      meaning: "Money paid to the hospital before the final bill.",
    },
    grossTotal: {
      name: "Gross total",
      meaning: "The full amount before any discount or advance is taken off.",
    },
  },
  idle: {
    heading: "Are you still there?",
    text: "To keep the bill private, it will be erased from this phone in 5 minutes if nothing happens.",
    keep: "Keep going",
  },
  ended: {
    heading: "Your session has ended",
    idle: "There was no activity for 30 minutes, so we erased the bill from this phone to keep it private.",
    clock:
      "We could not tell how long this page was left, so we erased the bill from this phone to keep it private.",
    again: "Start again",
  },
  erased: "Everything was erased from this phone.",
  checkErased: "This check was erased from this phone.",
  notOpened:
    "We could not open your check, so we erased it from this phone. Please start again.",
  /** The phone closed the tab and lost the key, so what was added cannot be opened. */
  closed: "Your phone closed this page. Please add the pages again.",
  updated: "The app was updated. Tap to reload.",
  notErased:
    "We could not erase everything. Please close any other Bill Check tabs, then try again.",
  notFound: {
    heading: "We could not find this page.",
    back: "Back to start",
  },
  failed: {
    heading: "Something went wrong. Please try again.",
    again: "Start again",
  },
} as const;

/** page 4, pages 5 and 6, pages 1, 2 and 7, or pages 9 to 12. */
function pages(numbers: number[]) {
  if (numbers.length === 1) return `page ${numbers[0]}`;
  const [first, last] = [numbers[0]!, numbers.at(-1)!];
  const inOneGo = last - first === numbers.length - 1;
  return numbers.length > 3 && inOneGo
    ? `pages ${first} to ${last}`
    : `pages ${numbers.slice(0, -1).join(", ")} and ${last}`;
}
const capital = (text: string) => text[0]!.toUpperCase() + text.slice(1);

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Sentences with a number in them. */
export const say = {
  page: (n: number) => `Page ${n}`,
  pages: (n: number) => count(n, "page"),
  pagesAdded: (n: number) => `${count(n, "page")} added`,
  pdfAdded: (pages: number) => `1 PDF, ${count(pages, "page")}`,
  gettingTools: (percent: number) =>
    `Getting your phone ready to read the bill: ${percent}% of about 20 MB. This is usually needed only once.`,
  readingPage: (page: number, of: number) =>
    `Reading page ${page} of ${of} on your phone.`,
  helpNeeded: (read: number, of: number, needed: number) =>
    `Your phone has read ${read} of ${count(of, "page")}. An AI service is helping to read ${count(needed, "page")}.`,
  helpingWith: (...numbers: number[]) =>
    `An AI service is helping to read ${pages(numbers)}.`,
  sentAgain: (...numbers: number[]) =>
    `Pages already read are safe. Only ${pages(numbers)} will be sent again.`,
  carriedOn: (page: number) => `We carried on from page ${page}.`,
  hardToRead: (page: number) => `Page ${page} is hard to read`,
  /** The first part is left out if it is not true. */
  clearerHelps: (page: number, othersAreFine: boolean) =>
    `${othersAreFine ? "The other pages are fine. " : ""}A clearer photo of page ${page} will let us check it.`,
  takeAgain: (page: number) => `Take page ${page} again`,
  withoutPage: (page: number) => `Continue without page ${page}`,
  /** F4: the numbers of pages in a sentence. */
  pageList: (...numbers: number[]) => capital(pages(numbers)),
  looksTheSame: (first: number, second: number) =>
    `Pages ${first} and ${second} look the same`,
  keepPage: (page: number) => `Keep page ${page}`,
  pageFirst: (page: number) => `Page ${page} comes first`,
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
  rowsGo: (last: number, next: number) =>
    `The rows go from ${last} to ${next}, so some rows are not here.`,
  addPages: (...numbers: number[]) => `Add ${pages(numbers)}`,
  notABill: (page: number) => `Page ${page} does not look like a bill`,
  removePage: (page: number) => `Remove page ${page}`,
  pageKept: (page: number) =>
    `Page ${page} was kept. It has nothing on it to check.`,
  /** Nobody could read them. */
  couldNotRead: (...numbers: number[]) =>
    `${capital(pages(numbers))} could not be read, so some checks are not complete.`,
  /** Some of their lines are shown. */
  partlyRead: (...numbers: number[]) =>
    `Some of ${pages(numbers)} could not be read, so some checks are not complete.`,
  /** Pages of a PDF whose text we could not use for a check. The numbers are those of the bill, not of a file. */
  pdfNotChecked: (...numbers: number[]) =>
    `${capital(pages(numbers))} could not be read well enough to check. So we have not checked the bill for possible errors.`,
  /** The family stopped waiting for them. */
  notRead: (...numbers: number[]) =>
    `${capital(pages(numbers))} ${numbers.length === 1 ? "was" : "were"} not read, so some checks are not complete.`,
  /** 10 Dec 2026 to 14 Dec 2026, 4 nights */
  stay: (from: string, to: string, nights: number | null) =>
    `${from} to ${to}${nights === null ? "" : `, ${count(nights, "night")}`}`,
  more: (amount: string) => `Lines come to ${amount} more than the total.`,
  notClear: (figure: string) => `${figure} not clear`,
  /** A line with only one of the two, such as on a bill without a Rate column. */
  quantityOnly: (quantity: string) => `Quantity ${quantity}`,
  rateOnly: (rate: string) => `Rate ${rate}`,
  regionalAfter: (row: number) =>
    `One line after row ${row} is in a regional language. We listed it as not read and left it out.`,
  unreadAfter: (row: number) =>
    `Something after row ${row} could not be read. We listed it as not read and left it out.`,
  totalsOnly: (page: number) => `Page ${page} has the totals only.`,
  clearerPhoto: (page: number) => `Add a clearer photo of page ${page}`,
  /** The day comes from the server, such as "1 January". */
  monthLimit: (day: string) =>
    `The AI service has reached its limit for this month. It is available again from ${day}. We have checked everything your phone could read, and listed the rest below.`,
};
