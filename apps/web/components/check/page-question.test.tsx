import { paperWords } from "@bill-check/core/papers";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, test, vi } from "vitest";
import {
  checkScreen,
  runChecks,
  say,
  statusOf,
  toCheckBill,
  wording,
} from "@bill-check/core";

import { items } from "@bill-check/core/items";
import { pageProblems, sayPages } from "@bill-check/core/pages";
import { pageOf, type Cells } from "@bill-check/core/made-up-page";
import { opening, type State } from "@/lib/check/check";
import {
  aiIsOff,
  noText,
  openAgain,
  readingCheck,
  wholePhoto,
} from "@/lib/check/made-up-check";
import { ofAi, part, says, withDoubts } from "@/lib/check/made-up-reading";
import { madeUpPdf } from "@/lib/check/memory";
import { CheckScreens } from "./screens";

// F4 S55 to S63: each question about the pages, what each answer does, and a reload, on a made-up phone.
// F4 Q4, Q6, Q7, Q9, Q12, Q15: assumed. The tests here depend on those choices.

let state: State = opening;
// The screens are loaded when they are first needed. Here they are there at once.
// Loaded later in the app (F6 S75.2). Here they are there at once.
vi.mock("./later", () => import("./later-screens"));
vi.mock("./page-question-lazy", () => import("./page-question"));
vi.mock("./use-check", () => ({ check: {}, useCheck: () => state }));
afterEach(() => void (state = opening));

const render = (now: State) => {
  state = now;
  return renderToStaticMarkup(<CheckScreens />)
    .replace(/<[^>]+>/g, "|")
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"')
    .replace(/\|+/g, "|");
};

const headings: Cells = {
  no: "#",
  name: "Particulars",
  qty: "Qty",
  rate: "Rate",
  amount: "Amount",
};
const names = [
  "Gauze Swab",
  "Urine Bag",
  "Cotton Roll",
  "Face Mask",
  "Bandage",
];
/** A row that costs ten rupees times its number, so that no two pages are alike by chance. */
const row = (no: number): Cells => ({
  no: String(no),
  name: `${names[no % 5]} ${String.fromCharCode(64 + no)}`,
  qty: "1",
  rate: `${10 * no}.00`,
  amount: `${10 * no}.00`,
});
const rows = (...numbers: number[]) => numbers.map(row);
const total = (rupees: number) => ({
  name: "Gross Total",
  amount: `${rupees}.00`,
});

type Sheet = (Cells | string)[];

/** A check with one photo for each sheet, read by the phone, with the first screen after the reading. */
async function reading(...sheets: Sheet[]) {
  return readingWith({}, ...sheets);
}
async function readingWith(
  plan: Parameters<typeof readingCheck>[1],
  ...sheets: Sheet[]
) {
  const files = sheets.map((_, i) => wholePhoto(`sheet${i + 1}.jpg`));
  const opened = await readingCheck(files, {
    ...plan,
    sees: (_, picture) =>
      pageOf(sheets[Number(/sheet(\d+)/.exec(picture)![1]) - 1]!),
  });
  await opened.check.read();
  return opened;
}
type Opened = Awaited<ReturnType<typeof reading>>;

/** The question on the screen. It asks about pages, never about a figure (S55.8). */
function asked({ state: now }: Pick<Opened, "state">) {
  expect(now().screen).toBe("page_question");
  const shown = render(now());
  expect(shown).not.toMatch(
    /!|please check|check (this|the) (figure|amount|row|line)/i,
  );
  return shown;
}
const pagesOf = ({ state: now }: Opened) =>
  now().reading!.pages.map(({ file }) => file);

const twoBills = [
  ["Bill No: IP-1000", headings, ...rows(1, 2)],
  ["Bill No: IP-2222", headings, ...rows(3, 4), total(70)],
];

describe("two bills", () => {
  test("S55.2 S56.2 S55.8 S55.9 it is asked before the first look", async () => {
    const opened = await reading(...twoBills);
    const shown = asked(opened);
    expect(shown).toContain(pageProblems.twoBills);
    expect(shown).toContain(pageProblems.oneAtATime);
    expect(shown).toContain(pageProblems.oneBill);
  });

  test("S56.3 S55.6 S55.7 the other bill leaves, and no request carries it or a bill number", async () => {
    const opened = await reading(...twoBills);
    const before = opened.sent.length;
    await opened.check.answerPages({ ask: "two_bills", choose: 1 });
    expect(opened.state().screen).toBe("first_look");
    expect(pagesOf(opened)).toHaveLength(1);
    expect(opened.sent.slice(before)).toEqual([]);
    expect(JSON.stringify(opened.sent)).not.toMatch(/IP-1000|IP-2222/);
    expect(render(opened.state())).not.toContain("Cotton Roll");
  });

  test("S55.3 S55.10 the question is there after a reload, and an answered one is not", async () => {
    const opened = await reading(...twoBills);
    opened.check.close();
    const again = await openAgain(opened);
    // The reading goes on by itself first, and finds that there is nothing left to read.
    await vi.waitFor(() => expect(again.state().busy).toBe(false));
    expect(asked(again)).toContain(pageProblems.twoBills);
    await again.check.answerPages({ ask: "two_bills", choose: "one" });
    expect(again.state().screen).not.toBe("page_question");
    again.check.close();
    const third = await openAgain(opened);
    await vi.waitFor(() => expect(third.state().busy).toBe(false));
    expect(third.state().screen).not.toBe("page_question");
    expect(third.state().reading!.pages).toHaveLength(2);
  });
});

describe("one page twice", () => {
  const sheet = [headings, ...rows(1, 2, 3)];

  test("S57.2 S57.4 asked, with nothing checked until it is answered, and one copy kept", async () => {
    const opened = await reading(sheet, sheet);
    const shown = asked(opened);
    expect(shown).toContain(sayPages.looksTheSame(1, 2));
    expect(shown).toContain(sayPages.keepPage(2));
    expect(shown).toContain(pageProblems.different);
    await opened.check.answerPages({ ask: "same_page", keep: 1 });
    expect(opened.state().screen).toBe("first_look");
    expect(pagesOf(opened)).toHaveLength(1);
  });

  test("S59.2 both buttons of a choice name their page", async () => {
    const plain = (no: number): Cells => ({ ...row(no), no: "" });
    const opened = await reading(
      [headings, plain(6), plain(7), total(160)],
      [
        "Date of Admission: 02/03/2026",
        "Date of Discharge: 07/03/2026",
        headings,
        plain(1),
        plain(2),
      ],
    );
    const shown = asked(opened);
    expect(shown).toContain(pageProblems.whichFirst);
    expect(shown).toContain("|Page 1|");
    expect(shown).toContain("|Page 2|");
    // What a screen reader says is what is written.
    expect(render(opened.state())).not.toContain("comes first|");
  });

  test("S57.2 'They are different pages' keeps both", async () => {
    const opened = await reading(sheet, sheet);
    await opened.check.answerPages({ ask: "same_page", keep: "both" });
    expect(opened.state().screen).toBe("first_look");
    expect(pagesOf(opened)).toHaveLength(2);
    // The checks run on both: nothing says a page may have been added twice.
    await opened.check.leaveFirstLook();
    expect(render(opened.state())).not.toContain(
      checkScreen.reasons.repeated_page,
    );
  });
});

describe("a missing page", () => {
  const first = ["Page 1 of 3", headings, ...rows(1, 2)];
  const third = ["Page 3 of 3", headings, ...rows(10, 11), total(240)];

  test("S58.3 it is named, and a family without it goes on", async () => {
    const opened = await reading(first, third);
    const shown = asked(opened);
    expect(shown).toContain("page 2");
    expect(shown).toContain(pageProblems.noPage);
    await opened.check.answerPages({ ask: "missing" });
    expect(opened.state().screen).toBe("first_look");
  });

  test("S58.1 with a page that could not be read, it is not called the last page we have (F4 Q17)", async () => {
    const opened = await readingCheck(
      [wholePhoto("sheet1.jpg"), wholePhoto("sheet2.jpg")],
      {
        replies: aiIsOff,
        sees: (_, picture) =>
          picture.includes("sheet1") ? pageOf(first) : noText(),
      },
    );
    await opened.check.read();
    const shown = asked(opened);
    expect(shown).toContain(
      'The bill says "Page 1 of 3". We could not read every page you added. If you added pages 2 and 3, add clearer photos of them.',
    );
    expect(shown).not.toContain("last page we have");
    // The clearer photo takes the place of the page, so it does not stay in the bill beside it.
    expect(shown).toContain(say.clearerPhoto(2));
  });

  test("S58.1 a page that the family stopped before is not called unreadable", async () => {
    const opened = await readingCheck(
      [wholePhoto("sheet1.jpg"), wholePhoto("sheet2.jpg")],
      {
        replies: aiIsOff,
        sees: (_, picture) =>
          picture.includes("sheet1") ? pageOf(first) : noText(),
      },
    );
    await opened.check.read();
    const now = opened.state();
    const [one, two] = now.reading!.pages;
    const shown = render({
      ...now,
      reading: {
        ...now.reading!,
        pages: [one!, { ...two!, leftOut: "stopped" }],
      },
    });
    expect(shown).toContain(say.notRead(2));
    expect(shown).toContain(wording.firstLook.notChecked.rest);
    expect(shown).not.toContain("could not read");
  });

  test("S58.3 'Add page 2' and back leaves the question open", async () => {
    const opened = await reading(first, third);
    await opened.check.addMorePages();
    expect(opened.state().screen).toBe("upload");
    await opened.check.back();
    await vi.waitFor(() => expect(opened.state().busy).toBe(false));
    expect(asked(opened)).toContain(pageProblems.noPage);
  });
});

test("S59.1 numbered pages in the wrong order are sorted without a question", async () => {
  const opened = await reading(
    ["Page 2 of 2", headings, ...rows(3, 4), total(100)],
    ["Page 1 of 2", headings, ...rows(1, 2)],
  );
  expect(opened.state().screen).toBe("first_look");
  expect(pagesOf(opened)).toEqual([2, 1]);
});

describe("a summary bill", () => {
  const summary: Sheet = [
    { name: "Particulars", amount: "Amount" },
    { name: "Pharmacy Charges", amount: "1200.00" },
    { name: "Laboratory Charges", amount: "800.00" },
    { name: "Room Charges", amount: "5000.00" },
    total(7000),
  ];

  test("S60.2 explained, and 'Continue without it' goes on", async () => {
    const opened = await reading(summary);
    const shown = asked(opened);
    expect(shown).toContain(pageProblems.summaryHeading);
    expect(shown).toContain(pageProblems.haveItemised);
    // F6 S70.4, in place of F4 Q8: the letter that asks for an itemised bill is offered.
    expect(shown).toContain(paperWords.letter.request);
    await opened.check.openPaper("item");
    expect(opened.state().screen).toBe("item");
    // S74.3: the question is still open, so there are no papers to go to, and no way round the question.
    expect(opened.check.hasPapers()).toBe(false);
    await opened.check.goToPapers();
    await opened.check.leavePapers();
    expect(opened.state().screen).toBe("page_question");
    await opened.check.openPaper("item");
    await opened.check.leaveLetter();
    expect(opened.state().screen).toBe("page_question");
    await opened.check.answerPages({ ask: "summary_bill" });
    expect(opened.state().screen).not.toBe("page_question");
  });
});

describe("a page that is not a bill", () => {
  const bill = [headings, ...rows(1, 2), total(30)];
  const letter = [
    "Dear family, thank you for choosing our hospital for your care.",
    "Please visit the outpatient clinic again after one week.",
  ];

  test("S61.1 S61.2 'Keep it' says that the page has nothing to check", async () => {
    const opened = await reading(bill, letter);
    const shown = asked(opened);
    expect(shown).toContain(sayPages.notABill(2));
    await opened.check.answerPages({ ask: "not_bill", remove: false });
    expect(opened.state().screen).toBe("first_look");
    expect(render(opened.state())).toContain(say.pageKept(2));
    expect(opened.sent).toEqual([]);
  });

  test("S61.3 S55.6 'Remove page 2' takes it out, and it was never sent", async () => {
    const opened = await reading(bill, letter);
    await opened.check.answerPages({ ask: "not_bill", remove: true });
    expect(opened.state().screen).toBe("first_look");
    expect(pagesOf(opened)).toHaveLength(1);
    expect(opened.sent).toEqual([]);
  });

  test("S55.9 with no bill page left, the pages can be added again", async () => {
    const opened = await reading(letter);
    asked(opened);
    await opened.check.answerPages({ ask: "not_bill", remove: true });
    expect(opened.state().screen).toBe("upload");
  });

  test("S55.9 Back from there does not show a result, also when the page is kept", async () => {
    const opened = await reading(letter);
    await opened.check.answerPages({ ask: "not_bill", remove: false });
    expect(opened.state().screen).toBe("upload");
    await opened.check.back();
    expect(opened.state().screen).toBe("moment");
  });

  test("S60.2 a summary bill answer goes with its file, also when a kept page stays", async () => {
    const summary = [
      { name: "Particulars", amount: "Amount" },
      { name: "Room Charges", amount: "2000.00" },
      { name: "Pharmacy Charges", amount: "500.00" },
      total(2500),
    ];
    const opened = await reading(summary, letter);
    await opened.check.answerPages({ ask: "summary_bill" });
    await opened.check.answerPages({ ask: "not_bill", remove: false });
    await opened.check.addMorePages();
    await opened.check.removeFile(1);
    expect(opened.state().reading!.bill.answers ?? []).not.toContainEqual(
      expect.objectContaining({ ask: "summary_bill" }),
    );
  });
});

describe("is every page here", () => {
  // Without row numbers, nothing shows that this one page is the whole bill.
  const unnumbered = (cells: Cells): Cells => ({ ...cells, no: "" });
  const top = {
    name: "Particulars",
    qty: "Qty",
    rate: "Rate",
    amount: "Amount",
  };
  const list = [top, ...rows(1, 2).map(unnumbered)];
  const short = [...list, total(500)];

  test("S63.1 asked when the total is higher than the rows", async () => {
    const opened = await readingWith({ replies: aiIsOff }, short);
    const shown = asked(opened);
    expect(shown).toContain(pageProblems.everyPage);
    expect(shown).toContain(pageProblems.totalHigher);
    expect(shown).toContain(pageProblems.notSure);
  });

  test("S63.3 'Yes' checks the total, as worth asking", async () => {
    const opened = await readingWith({ replies: aiIsOff }, short);
    await opened.check.answerPages({ ask: "every_page", answer: "yes" });
    expect(opened.state().screen).toBe("first_look");
    await opened.check.leaveFirstLook();
    const shown = render(opened.state());
    expect(shown).toContain("Worth asking");
    expect(shown).not.toContain("Likely error");
  });

  test("S63.4 'I am not sure' goes on, and it is not asked again", async () => {
    const opened = await readingWith({ replies: aiIsOff }, short);
    await opened.check.answerPages({ ask: "every_page", answer: "not_sure" });
    await opened.check.leaveFirstLook();
    expect(opened.state().screen).not.toBe("page_question");
  });

  test("S63.5 'No, let me add a page' and back leaves it open", async () => {
    const opened = await readingWith({ replies: aiIsOff }, short);
    await opened.check.addMorePages();
    await opened.check.back();
    await vi.waitFor(() => expect(opened.state().busy).toBe(false));
    expect(asked(opened)).toContain(pageProblems.everyPage);
  });

  test("S63.2 not asked when the readers differ on the total", async () => {
    const page = (rupees: number) => pageOf([...list, total(rupees)]);
    const opened = await readingCheck([wholePhoto("sheet1.jpg")], {
      sees: (reader) => page(reader === "tesseract" ? 900 : 500),
      replies: aiIsOff,
    });
    await opened.check.read();
    expect(opened.state().screen).toBe("first_look");
    await opened.check.leaveFirstLook();
    expect(opened.state().screen).not.toBe("page_question");
  });

  test("S63.6 with a second look to come, it is asked on the way to the bill check", async () => {
    const swab = (i: number, amount = 2 * i): Cells => ({
      name: `Gauze Swab ${String.fromCharCode(64 + i)}`,
      qty: "2",
      rate: `${i}.00`,
      amount: `${amount}.00`,
    });
    // The second reader has one amount wrong, so that row is looked at again.
    const page = (second: number) =>
      pageOf([
        top,
        swab(1),
        swab(2, second),
        ...[3, 4, 5, 6, 7, 8].map((i) => swab(i)),
        total(500),
      ]);
    const opened = await readingCheck([wholePhoto("sheet1.jpg")], {
      sees: (reader) => page(reader === "tesseract" ? 94 : 4),
      replies: says([ofAi(part(1, 8, { serial: null }))]),
    });
    await opened.check.read();
    // Not before the look has ended.
    expect(opened.state().screen).toBe("first_look");
    await vi.waitFor(() => expect(opened.state().reading!.now).toBeNull());
    await opened.check.leaveFirstLook();
    expect(asked(opened)).toContain(pageProblems.everyPage);
  });

  test("S63.2 not asked of a bill that adds up", async () => {
    const opened = await reading([...list, total(30)]);
    expect(opened.state().screen).toBe("first_look");
  });
});

test("S62.1 a page that nobody could read can be left out, and then nothing asks about every page", async () => {
  const top = { name: "Particulars", amount: "Amount" };
  const opened = await readingCheck(
    [wholePhoto("sheet1.jpg"), wholePhoto("sheet2.jpg")],
    {
      sees: (_, picture) =>
        picture.includes("sheet2")
          ? noText()
          : pageOf([top, { name: "Gauze", amount: "10.00" }, total(500)]),
      replies: says(["UNREADABLE"]),
    },
  );
  await opened.check.read();
  expect(opened.state().screen).toBe("unreadable");
  expect(render(opened.state())).toContain("Continue without page 2");
  await opened.check.continueWithout(2);
  await opened.check.leaveFirstLook();
  expect(opened.state().screen).not.toBe("page_question");
});

test("S55.1 a PDF of one bill brings no question", async () => {
  const { check, state: now } = await readingCheck([
    madeUpPdf("a.pdf", "2 pages"),
  ]);
  await check.read();
  expect(now().screen).toBe("first_look");
});

/** "Add more pages", one more photo, "Read my bill". The sheet is read from the list by its number. */
async function addSheet({ check }: Opened, number: number) {
  await check.addMorePages();
  await check.addFiles([wholePhoto(`sheet${number}.jpg`)]);
  return check.read();
}

const disabledButton = (text: string) =>
  new RegExp(`<button[^>]* disabled=""[^>]*>${text}<`);

describe("a page added later", () => {
  // Row 2 is charged twice as much as its quantity and rate say: a point that stays.
  const wrong = [headings, row(1), { ...row(2), amount: "40.00" }, total(50)];
  const next = [headings, ...rows(3, 4)];
  const sheets: Sheet[] = [wrong, next];
  const startWith = (
    seen: (number: number) => ReturnType<typeof pageOf> | "hang",
    plan: Parameters<typeof readingCheck>[1] = {},
  ) =>
    readingCheck([wholePhoto("sheet1.jpg")], {
      ...plan,
      sees: (_, picture) => seen(Number(/sheet(\d+)/.exec(picture)![1])),
    });
  const read = (number: number) => pageOf(sheets[number - 1]!);

  test("S64.1 the first look offers it", async () => {
    const opened = await startWith(read, { replies: aiIsOff });
    await opened.check.read();
    expect(render(opened.state())).toContain(checkScreen.addPages);
  });

  test("S64.2 S64.3 the new page is read on the phone, and the result stays meanwhile", async () => {
    const opened = await startWith(
      (number) => (number === 2 ? "hang" : read(number)),
      { replies: aiIsOff },
    );
    await opened.check.read();
    const before = render(opened.state());
    void addSheet(opened, 2);
    await vi.waitFor(() =>
      expect(opened.state().reading?.now).toMatchObject({ page: 2 }),
    );
    expect(opened.state().screen).toBe("first_look");
    expect(render(opened.state())).toContain("₹50.00");
    expect(before).toContain("₹50.00");
    await opened.check.stopReading();
  });

  test("S64.4 if the new page cannot be read, the points of the other pages stay", async () => {
    const opened = await startWith(
      (number) => (number === 2 ? noText() : read(number)),
      { replies: aiIsOff },
    );
    await opened.check.read();
    const points = () =>
      toCheckBill(
        opened.state().reading!.bill,
        opened.state().reading!.pages,
        opened.state().items!,
      );
    const before = runChecks(points()!).findings.map(({ key }) => key);
    expect(before).not.toEqual([]);
    await addSheet(opened, 2);
    expect(opened.state().screen).toBe("first_look");
    expect(runChecks(points()!).findings.map(({ key }) => key)).toEqual(before);
    expect(opened.state().reading!.pages).toHaveLength(2);
  });

  test("S64.5 'Yes, every page is here' counts as 'I am not sure' after a page is added", async () => {
    const list = [
      { name: "Particulars", amount: "Amount" },
      { name: "Gauze", amount: "10.00" },
      total(500),
    ];
    const more = [
      { name: "Particulars", amount: "Amount" },
      { name: "Cotton", amount: "20.00" },
    ];
    const opened = await startWith(
      (number) => pageOf(number === 1 ? list : more),
      { replies: aiIsOff },
    );
    await opened.check.read();
    await opened.check.answerPages({ ask: "every_page", answer: "yes" });
    const byWord = () =>
      toCheckBill(
        opened.state().reading!.bill,
        opened.state().reading!.pages,
        opened.state().items!,
      )!.pagesByWord;
    expect(byWord()).toBe(true);
    await addSheet(opened, 2);
    expect(byWord()).toBeUndefined();
    // And it is not asked a second time.
    expect(opened.state().screen).toBe("first_look");
  });

  test("S64.5 the answer about a missing page is dropped, and S64.6 a mark stays", async () => {
    const opened = await reading(
      ["Page 1 of 3", ...wrong.slice(0, 3)],
      ["Page 3 of 3", headings, ...rows(10, 11)],
    );
    await opened.check.answerPages({ ask: "missing" });
    await opened.check.mark(["CAL-01@1.1"], "not_pursuing");
    await opened.check.addMorePages();
    await opened.check.addFiles([wholePhoto("sheet1.jpg")]);
    await opened.check.read();
    const { bill } = opened.state().reading!;
    expect(bill.answers?.map(({ ask }) => ask)).not.toContain("missing");
    expect(bill.marks).toHaveProperty(["CAL-01@1.1"]);
  });

  const now = (opened: Opened) => opened.state().reading!;
  const judged = (opened: Opened) =>
    toCheckBill(now(opened).bill, now(opened).pages, opened.state().items!)!;

  test("S64.5 'Yes' does not count either while the added page is not read", async () => {
    const list = [
      { name: "Particulars", amount: "Amount" },
      { name: "Gauze", amount: "10.00" },
      total(500),
    ];
    const opened = await startWith(
      (number) => (number === 2 ? noText() : pageOf(list)),
      { replies: aiIsOff },
    );
    await opened.check.read();
    await opened.check.answerPages({ ask: "every_page", answer: "yes" });
    await addSheet(opened, 2);
    expect(judged(opened).pagesByWord).toBeUndefined();
  });

  test("S58.3 a file removed while pages are added is gone after Back", async () => {
    const opened = await reading(wrong, next);
    await opened.check.addMorePages();
    await opened.check.removeFile(opened.state().files[1]!.place);
    await opened.check.back();
    await vi.waitFor(() => expect(opened.state().busy).toBe(false));
    expect(now(opened).pages).toHaveLength(1);
  });

  test("S64.4 a page that is not read does not move the numbers of the pages after it", async () => {
    const opened = await startWith(
      (number) => (number === 2 ? noText() : read(number === 1 ? 1 : 2)),
      { replies: aiIsOff },
    );
    await opened.check.read();
    await opened.check.addMorePages();
    await opened.check.addFiles([
      wholePhoto("sheet2.jpg"),
      wholePhoto("sheet3.jpg"),
    ]);
    await opened.check.read();
    expect([...new Set(judged(opened).lines.map(({ id }) => id[0]))]).toEqual([
      "1",
      "3",
    ]);
  });

  test("S64.6 a clearer photo on a sorted bill keeps the order and the marks", async () => {
    const opened = await reading(
      ["Page 2 of 3", headings, ...rows(3, 4)],
      ["Page 1 of 3", headings, ...rows(1, 2)],
      ["Page 3 of 3", ...wrong.slice(0, 1), { ...row(5), amount: "90.00" }],
    );
    await opened.check.mark(["CAL-01@3.1"], "not_pursuing");
    const names = () => judged(opened).lines.map(({ id, text }) => id + text);
    const before = names();
    await opened.check.retake(2, [wholePhoto("sheet1.jpg")]);
    await vi.waitFor(() => expect(opened.state().busy).toBe(false));
    expect(names()).toEqual(before);
    expect(now(opened).bill.marks).toHaveProperty(["CAL-01@3.1"]);
    expect(opened.state().screen).not.toBe("page_question");
  });

  test("S64.4 a page added just before a reload counts as added", async () => {
    const opened = await startWith(
      (number) => (number === 2 ? noText() : read(number)),
      { replies: aiIsOff },
    );
    await opened.check.read();
    await opened.check.addMorePages();
    await opened.check.addFiles([wholePhoto("sheet2.jpg")]);
    opened.check.close();
    const again = await openAgain(opened);
    await again.check.read();
    expect(again.state().reading!.pages[1]!.added).toBe(true);
  });

  test("S58.3 Back after a reload on 'Add pages' shows the result, with its points", async () => {
    const opened = await startWith(read, { replies: aiIsOff });
    await opened.check.read();
    await opened.check.addMorePages();
    opened.check.close();
    const again = await openAgain(opened);
    await again.check.back();
    await vi.waitFor(() => expect(again.state().busy).toBe(false));
    expect(again.state().screen).toBe("first_look");
    expect(again.state().items).not.toBeNull();
  });

  test("S64.4 a clearer photo of an added page is still an added page", async () => {
    const opened = await startWith(
      (number) => (number === 1 ? read(1) : noText()),
      { replies: aiIsOff },
    );
    await opened.check.read();
    await addSheet(opened, 2);
    await opened.check.retake(2, [wholePhoto("sheet3.jpg")]);
    await vi.waitFor(() => expect(opened.state().busy).toBe(false));
    expect(now(opened).pages[1]!.added).toBe(true);
  });

  test("S64.3 on a PDF bill too, the result is held still while an added page is read", async () => {
    const opened = await readingCheck([madeUpPdf("first.pdf", "1 pages")], {
      replies: aiIsOff,
      sees: () => "hang",
    });
    await opened.check.read();
    void addSheet(opened, 2);
    await vi.waitFor(() => expect(now(opened).now).toBeTruthy());
    state = opened.state();
    const html = renderToStaticMarkup(<CheckScreens />);
    expect(html).toMatch(disabledButton(checkScreen.addPages));
    expect(html).not.toContain(wording.firstLook.change);
    // What only shows something still works.
    expect(html).toContain(checkScreen.seeLines);
    expect(html).not.toMatch(disabledButton(checkScreen.seeLines));
    await opened.check.stopReading();
  });

  test("S64.3 if stopping cannot be saved, 'Try again' can still be tapped", async () => {
    const opened = await readingCheck([madeUpPdf("first.pdf", "1 pages")], {
      replies: aiIsOff,
      sees: () => "hang",
    });
    await opened.check.read();
    void addSheet(opened, 2);
    await vi.waitFor(() => expect(now(opened).now).toBeTruthy());
    opened.store.saveReading = () => Promise.reject(new Error("full"));
    await opened.check.stopReading();
    state = opened.state();
    const html = renderToStaticMarkup(<CheckScreens />);
    expect(html).toContain(wording.firstLook.notChecked.again);
    expect(html).not.toMatch(
      disabledButton(wording.firstLook.notChecked.again),
    );
    const held =
      html.match(/<fieldset[^>]* disabled=""[^>]*>[\s\S]*?<\/fieldset>/g) ?? [];
    expect(held.join("")).not.toContain(wording.firstLook.notChecked.again);
  });

  test("S64.3 S64.4 the points stay on the screen, while and after an added page is read", async () => {
    let finish = false;
    const opened = await startWith(
      (number) => (number === 1 ? read(1) : finish ? noText() : "hang"),
      { replies: aiIsOff },
    );
    await opened.check.read();
    // The button to the bill check is there only if the bill was checked.
    const ready = "See the bill check";
    expect(render(opened.state())).toContain(ready);
    void addSheet(opened, 2);
    await vi.waitFor(() => expect(now(opened).now).toMatchObject({ page: 2 }));
    expect(render(opened.state())).toContain(ready);
    // Nothing that would do nothing can be tapped.
    state = opened.state();
    const html = renderToStaticMarkup(<CheckScreens />);
    expect(html).toMatch(/<button[^>]* disabled=""[^>]*>See the bill check</);
    // Also what stands in the result itself.
    expect(html).not.toContain(wording.firstLook.change);
    await opened.check.stopReading();
    finish = true;
    await vi.waitFor(() => expect(opened.state().busy).toBe(false));
    expect(render(opened.state())).toContain(ready);
  });

  const remove = async (opened: Opened, file: number) => {
    await opened.check.addMorePages();
    await opened.check.removeFile(file);
    await opened.check.read();
    await vi.waitFor(() => expect(opened.state().busy).toBe(false));
  };

  test("S59.1 an order chosen for deleted files is not kept for the bill added in their place", async () => {
    const plain = (no: number): Cells => ({ ...row(no), no: "" });
    const later = [headings, plain(6), plain(7), total(160)];
    const earlier = [
      "Date of Admission: 02/03/2026",
      "Date of Discharge: 07/03/2026",
      headings,
      plain(1),
      plain(2),
    ];
    const bill: Sheet[] = [later, earlier, later, earlier];
    const opened = await startWith((number) => pageOf(bill[number - 1]!), {
      replies: aiIsOff,
    });
    await opened.check.addFiles([wholePhoto("sheet2.jpg")]);
    await opened.check.read();
    await opened.check.answerPages({ ask: "order", first: 1 });
    await opened.check.addMorePages();
    for (const { place } of [...opened.state().files])
      await opened.check.removeFile(place);
    await opened.check.addFiles([
      wholePhoto("sheet3.jpg"),
      wholePhoto("sheet4.jpg"),
    ]);
    await opened.check.read();
    expect(now(opened).bill.answers ?? []).toEqual([]);
    expect(asked(opened)).toContain(pageProblems.whichFirst);
  });

  test("S56.3 with the chosen bill's file deleted, the other bill is back", async () => {
    const opened = await reading(...twoBills);
    await opened.check.answerPages({ ask: "two_bills", choose: 0 });
    await remove(opened, 1);
    expect(pagesOf(opened)).toEqual([2]);
    expect(opened.state().screen).not.toBe("upload");
  });

  test("S56.3 pages that come back are as they were read", async () => {
    const opened = await reading(...twoBills);
    await opened.check.answerPages({ ask: "two_bills", choose: 0 });
    await opened.check.addMorePages();
    await opened.check.removeFile(1);
    expect(now(opened).pages.map(({ file }) => file)).toEqual([2]);
    expect(now(opened).pages[0]!.results).not.toEqual({});
  });

  test("S55.10 deleting another file answers nothing again and restores nothing", async () => {
    const copy = [headings, ...rows(1, 2)];
    const opened = await reading(
      copy,
      copy,
      [
        "Dear family, thank you for choosing our hospital for your care.",
        "Please visit the outpatient clinic again after one week.",
      ],
      [headings, ...rows(6, 7)],
    );
    for (const reply of [
      { ask: "same_page", keep: 0 },
      { ask: "not_bill", remove: true },
    ] as const) {
      asked(opened);
      await opened.check.answerPages(reply);
    }
    const removed = () => now(opened).bill.removed!.map(({ file }) => file);
    expect(removed()).toEqual([2, 3]);
    await opened.check.addMorePages();
    await opened.check.removeFile(4);
    expect(removed()).toEqual([2, 3]);
    expect(now(opened).bill.answers!.map(({ ask }) => ask)).toContain(
      "same_page",
    );
  });

  test("S57.2 with the kept copy's file deleted, the other copy is back", async () => {
    const sheet = [headings, ...rows(1, 2, 3)];
    const opened = await reading(sheet, sheet);
    await opened.check.answerPages({ ask: "same_page", keep: 1 });
    await remove(opened, 2);
    expect(pagesOf(opened)).toEqual([1]);
  });

  test("S58.3 a page left unread when another file is deleted is read on Back", async () => {
    const opened = await startWith(read, { replies: aiIsOff });
    await opened.check.read();
    await opened.check.addMorePages();
    await opened.check.addFiles([
      wholePhoto("sheet2.jpg"),
      wholePhoto("sheet2b.jpg"),
    ]);
    await opened.check.removeFile(opened.state().files.at(-1)!.place);
    await opened.check.back();
    await vi.waitFor(() => expect(opened.state().busy).toBe(false));
    expect(now(opened).pages).toHaveLength(2);
    expect(judged(opened).lines).toHaveLength(4);
  });

  test("S58.3 a late Back does nothing once the family has left the screen", async () => {
    let arrive = () => {};
    let slow = false;
    const opened = await readingCheck(
      [wholePhoto("sheet1.jpg")],
      { sees: (_, picture) => read(Number(/sheet(\d+)/.exec(picture)![1])) },
      async () => {
        if (slow) await new Promise<void>((done) => (arrive = done));
        return items;
      },
    );
    await opened.check.read();
    await opened.check.addMorePages();
    opened.check.close();
    slow = true;
    const again = await openAgain(opened);
    const back = again.check.back();
    await again.check.discard();
    arrive();
    await expect(back).resolves.toBeUndefined();
    expect(again.state().screen).not.toBe("first_look");
  });

  test("S64.3 with no signal, the added page waits on a screen that has its buttons", async () => {
    const opened = await startWith(
      (number) => (number === 2 ? noText() : read(number)),
      { replies: aiIsOff },
    );
    await opened.check.read();
    opened.plan.online = false;
    await addSheet(opened, 2);
    expect(opened.state().reading!.now?.stage).toBe("signal");
    expect(render(opened.state())).toContain(wording.reading.signal.again);
  });

  test("S64.3 the progress is shown once, also for a bill that cannot be checked", async () => {
    const opened = await startWith(
      (number) => (number === 2 ? "hang" : read(number)),
      { replies: aiIsOff },
    );
    await opened.check.read();
    void addSheet(opened, 2);
    await vi.waitFor(() => expect(now(opened).now).toMatchObject({ page: 2 }));
    // Without the item list nothing is checked yet.
    expect(
      render({ ...opened.state(), items: null }).split("Page 2|"),
    ).toHaveLength(2);
    await opened.check.stopReading();
  });

  test("S64.3 the progress of an added page is shown with the result", async () => {
    const opened = await startWith(
      (number) => (number === 2 ? "hang" : read(number)),
      { replies: aiIsOff },
    );
    await opened.check.read();
    void addSheet(opened, 2);
    await vi.waitFor(() => expect(now(opened).now).toMatchObject({ page: 2 }));
    expect(render(opened.state())).toContain("Page 2");
    await opened.check.stopReading();
  });

  test("S64.3 while an earlier page is read again, no point shows from half a bill", async () => {
    let hang = false;
    const opened = await startWith(
      (number) => (hang && number === 1 ? "hang" : read(number === 2 ? 2 : 1)),
      { replies: aiIsOff },
    );
    await opened.check.read();
    await addSheet(opened, 2);
    hang = true;
    void opened.check.retake(1, [wholePhoto("sheet1.jpg")]);
    await vi.waitFor(() => expect(now(opened).now).toMatchObject({ page: 1 }));
    expect(render(opened.state())).not.toContain("See the bill check");
    await opened.check.stopReading();
  });

  test("S64.4 a doubtful added page is judged the same every time", async () => {
    const opened = await readingCheck([wholePhoto("sheet1.jpg")], {
      replies: aiIsOff,
      sees: (reader, picture, turn) =>
        picture.includes("sheet2")
          ? withDoubts(3, 1, 2, 3)(reader, picture, turn)
          : read(1),
    });
    await opened.check.read();
    await addSheet(opened, 2);
    const status = () => statusOf(now(opened).bill, now(opened).pages[1]!, 2);
    const first = [status(), !!now(opened).pages[1]!.doubts];
    for (let i = 0; i < 2; i++) await opened.check.tryAgain();
    expect([status(), !!now(opened).pages[1]!.doubts]).toEqual(first);
    expect(first[1]).toBe(true);
  });

  test("S58.3 back from adding, without a new page, the result is there again", async () => {
    const opened = await startWith(read, { replies: aiIsOff });
    await opened.check.read();
    await opened.check.addMorePages();
    await opened.check.back();
    expect(opened.state().screen).toBe("first_look");
  });
});
