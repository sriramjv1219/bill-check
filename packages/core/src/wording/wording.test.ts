import { expect, test } from "vitest";
import { say, wording } from ".";
import { savingWords } from "./saving";
import { pageProblems, sayPages } from "./pages";
import { checkScreen, sayCheck } from "./check";
import { saySecondLook, sayUnconfirmed, secondLook } from "./second-look";
import { papers, place, points, whoToAsk } from "./points";

// Words that accuse, or that promise something. See docs/PRODUCT.md, "Never".
const blocked =
  /\b(fraud\w*|scam\w*|cheat\w*|illegal\w*|overcharg\w*|guilt\w*|refund\w*|sav(ed|ings?)\b.*₹|you\s+(have\s+)?saved|money\s+saved)|!/i;

const sentences = (part: unknown): string[] =>
  typeof part !== "object"
    ? [String(part)]
    : Object.values(part as Record<string, unknown>).flatMap(sentences);

test("no sentence contains a blocked word or an exclamation mark", () => {
  const numbered = Object.values({ ...say, ...sayPages }).flatMap((say) => [
    (say as (n: number) => string)(1),
    (say as (n: number) => string)(2),
  ]);
  const all = [...sentences(wording), ...sentences(pageProblems), ...numbered];
  expect(all.length).toBeGreaterThan(0);
  // A label for what the hospital printed itself. It promises nothing.
  const printed: string = wording.firstLook.money.refund;
  expect(
    all.filter((sentence) => blocked.test(sentence) && sentence !== printed),
  ).toEqual([]);
});

test("F7 no sentence about a saved copy accuses, promises or exclaims", () => {
  // "you saved" is about a copy here, never about money.
  const accusing =
    /\b(fraud\w*|scam\w*|cheat\w*|illegal\w*|overcharg\w*|guilt\w*|refund\w*)|₹|!/i;
  const all = sentences(savingWords);
  expect(all.length).toBeGreaterThan(30);
  expect(all.filter((sentence) => accusing.test(sentence))).toEqual([]);
});

test("S37.1 no sentence of a point contains a blocked word or an exclamation mark", () => {
  // Every blank is filled with its own name.
  const values = new Proxy({}, { get: (_, name) => String(name) });
  const all = [
    place(2, 14, 1),
    place(2, null, 3),
    ...Object.values(papers),
    ...Object.values(whoToAsk),
    ...Object.values(points).flatMap(({ what, why, ask }) => [
      what(values),
      why,
      ask,
    ]),
  ];
  expect(all.filter((sentence) => blocked.test(sentence))).toEqual([]);
});

test("S45.2 no sentence of the bill check screens contains a blocked word or an exclamation mark", () => {
  const all = [
    ...sentences(checkScreen),
    ...Object.values(sayCheck).flatMap((say) =>
      [1, 2].map((n) => (say as (a: number, b: number) => string)(n, n)),
    ),
  ];
  expect(all.filter((sentence) => blocked.test(sentence))).toEqual([]);
});

const unconfirmed = [
  { what: "mrp", page: 4, row: { serial: 41, at: 3 } },
  { what: "amount", page: 4, row: { serial: null, at: 3 } },
  { what: "slip", page: 4, row: { serial: 41, at: 3 } },
  { what: "slip", page: 4, row: null },
  { what: "total", page: 4, row: null, total: "net" },
  { what: "stay", page: 1, row: null },
] as const;

test("S52.3 no sentence about a photo bill contains a blocked word or an exclamation mark, or asks for a check", () => {
  const all = [
    ...sentences(secondLook),
    ...unconfirmed.map((one) => sayUnconfirmed({ checkId: "CAL-01", ...one })),
    saySecondLook.done(2, 7),
    saySecondLook.notConfirmed(3),
    saySecondLook.workedOut("Amount", "₹1.00"),
    saySecondLook.workedOut("Amount", null),
    saySecondLook.totalWorkedOut("roundOff", "₹1.00"),
    saySecondLook.weRead("₹1.00"),
    saySecondLook.weRead(null),
  ];
  expect(all.filter((sentence) => blocked.test(sentence))).toEqual([]);
  expect(all.filter((sentence) => /please|is this/i.test(sentence))).toEqual(
    [],
  );
});

test("S53.1 S53.2 S53.3 S53.7 S52.4 S52.5 (F6 S75) the first look of photos has exactly the approved sentences", () => {
  expect(secondLook).toEqual({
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
    // F5 Q1: approved by the founder on 30 December 2026, down to the end.
    someFromPhotos:
      'Some pages of this bill were read from photos. Points from those pages say "Worth asking".',
    leftOut:
      "These are left out of the points above, the letters and the summary.",
    workedOut: "Worked out from the other figures",
    readTwice: "One row here was read twice, so it is counted once.",
  });
  expect(saySecondLook.done(2, 7)).toBe("2 of 7 done.");
  expect(saySecondLook.notConfirmed(1)).toBe("What we could not confirm (1)");
});

test("S52.1 S48.3 F5 Q1 what could not be confirmed or was worked out", () => {
  expect(
    unconfirmed.map((one) => sayUnconfirmed({ checkId: "CAL-01", ...one })),
  ).toEqual([
    "We could not read the MRP on page 4, row 41 clearly, so we left it out.",
    "We could not read the amount on page 4, line 3 clearly, so we left it out.",
    "We could not be sure of the figures on page 4, row 41, so we left it out.",
    "We could not be sure of the figures on page 4, so we left it out.",
    "We could not read the amount to pay on page 4 clearly, so we left it out.",
    "We could not read the stay dates on page 1 clearly, so we left out what depends on them.",
  ]);
  expect(saySecondLook.workedOut("Amount", "₹720.00")).toBe(
    "Amount worked out from the total. We read ₹720.00.",
  );
  expect(saySecondLook.totalWorkedOut("roundOff", "₹0.50")).toBe(
    "Round-off: worked out from the other figures. We read ₹0.50.",
  );
  expect(saySecondLook.workedOut("Quantity", null)).toBe(
    "Quantity worked out from the total. We could not read it.",
  );
});

test("the guard catches the words it is for", () => {
  for (const bad of [
    "You were overcharged",
    "You saved money",
    "This is a scam",
    "Cheated",
    "Hurry!",
  ])
    expect(bad).toMatch(blocked);
});

// Written out again on purpose. If a sentence changes or goes missing, this fails until the
// founder has approved the new one.
test("S1.1 S1.2 Start has exactly the approved sentences", () => {
  expect(wording.start).toEqual({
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
  });
});

test("S2.1 S2.2 Consent has exactly the approved sentences", () => {
  expect(wording.consent).toEqual({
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
  });
});

test("S8.3 S8.6 erasing, and a failure to erase, are said in the approved words", () => {
  expect(wording.erased).toBe("Everything was erased from this phone.");
  expect(wording.notErased).toBe(
    "We could not erase everything. Please close any other Bill Check tabs, then try again.",
  );
});

test("a check that cannot be opened is explained in the approved words", () => {
  expect(wording.notOpened).toBe(
    "We could not open your check, so we erased it from this phone. Please start again.",
  );
});

test("S3.1 S3.3 Declined has exactly the approved sentences", () => {
  expect(wording.declined).toEqual({
    heading: "That is fine. Nothing was sent",
    stopped:
      "We cannot read a bill without your agreement, so the check stops here. Nothing was uploaded or kept.",
    ask: {
      before: "You can still ask the hospital for an ",
      after: ". It lists every charge on its own line.",
    },
    readAgain: "Read the notice again",
    back: "Back to start",
  });
  expect(wording.terms.itemisedBill).toEqual({
    name: "Itemised bill",
    meaning:
      "A bill that lists every charge on its own line, with quantity and rate.",
  });
});

test("S4.1 S4.2 S4.3 S4.5 Moment and Add the bill have exactly the approved sentences", () => {
  expect(wording.moment).toEqual({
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
  });
  expect(wording.upload).toEqual({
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
  });
});

test("S21.2 S23.4 S24.1 S24.3 S26.4 S27.1 reading has exactly the approved sentences", () => {
  expect(wording.reading).toEqual({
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
  });
  expect([
    say.gettingTools(60),
    say.readingPage(3, 8),
    say.helpNeeded(6, 8, 2),
    say.helpingWith(4),
    say.helpingWith(9, 10, 11, 12),
    say.sentAgain(4),
    say.carriedOn(5),
  ]).toEqual([
    "Getting your phone ready to read the bill: 60% of about 20 MB. This is usually needed only once.",
    "Reading page 3 of 8 on your phone.",
    "Your phone has read 6 of 8 pages. An AI service is helping to read 2 pages.",
    "An AI service is helping to read page 4.",
    "An AI service is helping to read pages 9 to 12.",
    "Pages already read are safe. Only page 4 will be sent again.",
    "We carried on from page 5.",
  ]);
});

test("S23.5 S26.1 S26.2 S29.1 S29.2 S29.4 what was not read has exactly the approved sentences", () => {
  expect([
    say.hardToRead(4),
    say.clearerHelps(4, true),
    say.clearerHelps(1, false),
    say.takeAgain(4),
    say.withoutPage(4),
    say.couldNotRead(4),
    say.partlyRead(4),
    say.partlyRead(4, 5),
    say.notRead(5, 6),
    say.clearerPhoto(4),
    say.monthLimit("1 January"),
    say.helpingWith(1, 2, 7),
    say.pdfNotChecked(4),
  ]).toEqual([
    "Page 4 is hard to read",
    "The other pages are fine. A clearer photo of page 4 will let us check it.",
    "A clearer photo of page 1 will let us check it.",
    "Take page 4 again",
    "Continue without page 4",
    "Page 4 could not be read, so some checks are not complete.",
    "Some of page 4 could not be read, so some checks are not complete.",
    "Some of pages 4 and 5 could not be read, so some checks are not complete.",
    "Pages 5 and 6 were not read, so some checks are not complete.",
    "Add a clearer photo of page 4",
    "The AI service has reached its limit for this month. It is available again from 1 January. We have checked everything your phone could read, and listed the rest below.",
    "An AI service is helping to read pages 1, 2 and 7.",
    "Page 4 could not be read well enough to check. So we have not checked the bill for possible errors.",
  ]);
  expect(wording.nothingRead).toEqual({
    heading: "We could not read this bill today",
    calm: "This does not mean anything is wrong with the bill.",
    ask: {
      before: "You can try again later, or ask the hospital for an ",
      after: ".",
    },
    back: "Back to my pages",
  });
  expect(wording.firstLook).toEqual({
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
      },
      notItemised: "Not itemised or not read",
      discount: "Discount",
      tax: "Tax",
      roundOff: "Round-off",
      net: "Net total",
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
  });
});

test("S30.2 S30.3 the correction of the hospital and dates has exactly the approved sentences", () => {
  expect(wording.stay).toEqual({
    heading: "Change the hospital or dates",
    text: "Your change is used in the report and letters. A hospital name you type is never saved by us.",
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
  });
});

test("S30.1 S31.2 S31.3 S31.4 S33.2 the numbers of the result are in the approved sentences", () => {
  expect([
    say.stay("10 Dec 2026", "14 Dec 2026", 4),
    say.stay("10 Dec 2026", "11 Dec 2026", 1),
    say.stay("10 Dec 2026", "9 Dec 2026", null),
    say.more("₹12.00"),
    say.notClear("quantity"),
    say.regionalAfter(19),
    say.unreadAfter(19),
    say.totalsOnly(6),
    say.quantityOnly("2"),
    say.rateOnly("₹12.00"),
  ]).toEqual([
    "10 Dec 2026 to 14 Dec 2026, 4 nights",
    "10 Dec 2026 to 11 Dec 2026, 1 night",
    "10 Dec 2026 to 9 Dec 2026",
    "Lines come to ₹12.00 more than the total.",
    "quantity not clear",
    "One line after row 19 is in a regional language. We listed it as not read and left it out.",
    "Something after row 19 could not be read. We listed it as not read and left it out.",
    "Page 6 has the totals only.",
    "Quantity 2",
    "Rate ₹12.00",
  ]);
  const { consumables, advance, grossTotal } = wording.terms;
  expect([consumables, advance, grossTotal]).toEqual([
    {
      name: "Consumables",
      meaning:
        "Items used once during care, such as gloves, syringes and dressings.",
    },
    {
      name: "Advance",
      meaning: "Money paid to the hospital before the final bill.",
    },
    {
      name: "Gross total",
      meaning: "The full amount before any discount or advance is taken off.",
    },
  ]);
});

test("S16.1 S16.3 a protected PDF has exactly the approved sentences", () => {
  expect(wording.password).toEqual({
    heading: "This PDF needs a password",
    text: "It is often in the message or email that came with the bill. We use it once to open the file, and never keep it.",
    label: "PDF password",
    open: "Open the PDF",
    other: "Use another file",
    wrong: "That password did not open the PDF. Please try again.",
    empty: "Please enter the password.",
  });
});

test("S5.1 S5.2 S5.3 S5.4 S8.1 progress, the Menu and its boxes have exactly the approved sentences", () => {
  expect(wording.progress).toEqual({
    steps: 5,
    before: "Step 1 of 5: Before you start",
    upload: "Step 2 of 5: Add the bill",
    check: "Step 3 of 5: Check",
    ask: "Step 4 of 5: Ask",
    finish: "Step 5 of 5: Finish",
  });
  expect([wording.close, wording.back]).toEqual(["Close", "Back"]);
  expect(wording.menu).toEqual({
    title: "Menu",
    howThisWorks: {
      title: "How this works",
      text: "Your phone reads the bill. An AI service helps with parts your phone cannot read clearly. Fixed rules, not AI, run 16 checks and choose the wording. Points are questions for the hospital, not conclusions.",
    },
  });
  expect(wording.discard).toEqual({
    action: "Discard everything",
    question: "Discard everything?",
    warning:
      "This erases the bill, your answers and any papers you have not downloaded. It cannot be undone.",
    keep: "Keep going",
  });
});

test("S9.3 S9.7 the end of a session has exactly the approved sentences", () => {
  expect(wording.ended).toEqual({
    heading: "Your session has ended",
    idle: "There was no activity for 30 minutes, so we erased the bill from this phone to keep it private.",
    clock:
      "We could not tell how long this page was left, so we erased the bill from this phone to keep it private.",
    again: "Start again",
  });
});

test("S9.1 S9.2 the warning has exactly the approved sentences", () => {
  expect(wording.idle).toEqual({
    heading: "Are you still there?",
    text: "To keep the bill private, it will be erased from this phone in 5 minutes if nothing happens.",
    keep: "Keep going",
  });
});

test("S17.1 the number of pages reads right for one and for many", () => {
  expect([say.pagesAdded(1), say.pagesAdded(6)]).toEqual([
    "1 page added",
    "6 pages added",
  ]);
  expect([say.pdfAdded(1), say.pdfAdded(6)]).toEqual([
    "1 PDF, 1 page",
    "1 PDF, 6 pages",
  ]);
  expect([say.pages(1), say.pages(6), say.page(4)]).toEqual([
    "1 page",
    "6 pages",
    "Page 4",
  ]);
});

test("S17.3 S17.6 the sentences about added pages are the approved ones", () => {
  expect(wording.upload.heading).toBe("Add every page of the bill");
  expect(wording.upload.none).toBe("Add at least one page to continue.");
  expect(wording.closed).toBe(
    "Your phone closed this page. Please add the pages again.",
  );
  expect(wording.checkErased).toBe("This check was erased from this phone.");
  expect(wording.updated).toBe("The app was updated. Tap to reload.");
});
