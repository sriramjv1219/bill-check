import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, test, vi } from "vitest";
import {
  checkScreen,
  judge,
  lineEdit,
  markKeys,
  newBill,
  secondLook,
  toBill,
  typedOf,
  wording,
  type BillRecord,
  type LookRecord,
  type PageRecord,
} from "@bill-check/core";
import { items } from "@bill-check/core/items";
import { pageOf } from "@bill-check/core/made-up-page";
import { opening, type State } from "@/lib/check/check";
import {
  noText,
  openAgain,
  readingCheck,
  wholePhoto,
} from "@/lib/check/made-up-check";
import { ofAi, part, says, withDoubts } from "@/lib/check/made-up-reading";
import { photoKeys, photosOf } from "@/lib/test-tools/photo-bills";
import { photoRecord } from "@/lib/test-tools/settled-photos";
import { pageWithRows } from "@/lib/readers/made-up-phone";
import { FindingScreen, markOf } from "./finding";
import { CheckScreens } from "./screens";

// What the review of Stage 6 of F5 found on the screens. Each of these showed something else before.

let state: State = opening;
// Loaded later in the app (F6 S75.2). Here they are there at once.
vi.mock("./later", () => import("./later-screens"));
vi.mock("./use-check", () => ({ check: {}, useCheck: () => state }));
afterEach(() => void (state = opening));

const plain = (html: string) =>
  html
    .replace(/<[^>]+>/g, "|")
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"')
    .replace(/\|+/g, "|");
const render = (now: State) => {
  state = now;
  return plain(renderToStaticMarkup(<CheckScreens />));
};
const show = (
  pages: PageRecord[],
  bill: Partial<BillRecord> = {},
  more: Partial<State> = {},
) =>
  render({
    ...opening,
    screen: "first_look",
    items,
    busy: false,
    reading: {
      pages,
      now: null,
      carriedOn: null,
      bill: { ...newBill("r"), ...bill },
    },
    ...more,
  });
const pagesOf = (bill: string) =>
  photosOf(
    photoKeys("60").find((one) => one.bill === bill)!,
    "60",
  ).map(({ reading }, i) => photoRecord(i + 1, reading));
const times = (shown: string, words: string) => shown.split(words).length - 1;
const again = `|${checkScreen.tryAgain}|`;
const reads = (sent: { route: string }[]) =>
  sent.filter(({ route }) => route === "read").length;
/** A look at the first doubtful row of a page, which failed. */
const failedLook = (pages: PageRecord[]) => {
  const { evidence } = judge(newBill("r"), pages, items)!;
  const [id] = evidence.unsettled;
  return {
    looks: [
      {
        ...{
          page: Number(id!.split(".")[0]),
          look: "check",
          want: "rows",
          why: "rows_disagree",
        },
        ...{ ids: [id!], around: [], state: "failed" },
      } as unknown as LookRecord,
    ],
  };
};

test("1. S48.3 on the screen of a point, a figure that a sum changed is said beside what we read", async () => {
  const row = (no: number, name: string, ...figures: string[]) => {
    const [qty, rate, mrp, amount] = figures;
    return { no: String(no), name, qty, rate, mrp, amount };
  };
  const page = pageOf([
    {
      ...{ no: "#", name: "Particulars", qty: "Qty", rate: "Rate" },
      ...{ mrp: "MRP", amount: "Amount" },
    },
    "PHARMACY",
    row(1, "Paracetamol 500 mg tablet", "2", "60.00", "50.00", "720.00"),
    row(2, "Gauze Swab", "3", "10.00", "15.00", "30.00"),
    row(3, "Cotton Roll", "1", "40.00", "45.00", "40.00"),
    { name: "Grand Total", amount: "190.00" },
  ] as Parameters<typeof pageOf>[0]);
  // F5 Q4: an amount is corrected only after AI has read it. It reads what the phone read.
  const row1 = {
    ...{ section: null, text: "Paracetamol 500 mg tablet", serial: 1 },
    ...{ qty: "2", rate: "60.00", mrp: "50.00", amount: "720.00" },
  };
  const { check, state } = await readingCheck([wholePhoto("a.jpg")], {
    sees: () => page,
    replies: says([ofAi(part(1, 1, row1))]),
  });
  await check.read();
  const { bill, pages } = state().reading!;
  const judged = judge(bill, pages, items)!;
  const finding = judged.findings.find(({ checkId }) => checkId === "RX-01")!;
  const screen = (own = finding, checkBill = judged.checkBill) =>
    plain(
      renderToStaticMarkup(
        <FindingScreen
          finding={own}
          bill={checkBill}
          version={1}
          mark={undefined}
          onBack={() => {}}
          onCorrect={() => {}}
        />,
      ),
    );
  expect(screen()).toContain(
    "Amount worked out from the total. We read ₹720.00.",
  );
  // The same for a point about a total, which has no line.
  const ofTotal = { ...finding, checkId: "CAL-03", lineIds: [], places: [] };
  expect(
    screen(ofTotal as never, {
      ...judged.checkBill,
      totalsReadAs: { gross: 90_000 },
    }),
  ).toContain("Total: worked out from the other figures. We read ₹900.00.");
  // One that this point does not compare is not named beside it.
  expect(
    screen(ofTotal as never, {
      ...judged.checkBill,
      totalsReadAs: { balance: 90_000 },
    }),
  ).not.toContain("worked out");
});

test("2. S53.1 a phone that is full keeps nobody on the first look", async () => {
  const { check, state, store } = await readingCheck([wholePhoto("a.jpg")]);
  await check.read();
  store.update = () => Promise.reject(new Error("full"));
  await check.leaveFirstLook();
  expect(state().problem).toBeNull();
  expect(render(state())).not.toContain(secondLook.open);
  // An older problem does not take the button away either.
  expect(
    show(pagesOf("bill-013"), {}, { problem: { field: "failed" } }),
  ).toContain(secondLook.open);
});

test("3. S50.5 without a look left, Try again is not offered because of a page that is clear", async () => {
  const { check, state } = await readingCheck(
    [wholePhoto("a.jpg"), wholePhoto("b.jpg")],
    {
      // a.jpg has fewer rows than b.jpg, so that they are not one page twice.
      sees: (...what) =>
        what[1].includes("b.jpg")
          ? (withDoubts(5, 2)(what[0], "", 1) as never)
          : pageWithRows(1, 3),
      replies: says(["UNREADABLE"], { extraLooks: 0 }),
    },
  );
  await check.read();
  const shown = render(state());
  expect(state().reading!.pages.map(({ asked }) => asked)).toEqual([
    false,
    true,
  ]);
  expect(shown).toContain(secondLook.failed.heading);
  expect(times(shown, again)).toBe(0);
});

test("4. S53.7 Try again asks for the whole page once more, if AI could not give it", async () => {
  const { check, state, plan, sent } = await readingCheck(
    [wholePhoto("a.jpg")],
    { sees: withDoubts(7, 2, 4, 6), replies: says(["BAD_READING"]) },
  );
  await check.read();
  expect(times(render(state()), again)).toBe(1);
  const before = reads(sent);
  plan.replies = says([ofAi(part(1, 7))]);
  await check.tryAgain();
  expect(reads(sent)).toBeGreaterThan(before);
  expect(state().reading!.pages[0]!.results.O3).toMatchObject({ ok: true });
  expect(render(state())).not.toContain(secondLook.failed.heading);
});

test("4. S50.5 a page that AI cannot read is not asked about again", async () => {
  const { check, state } = await readingCheck([wholePhoto("a.jpg")], {
    sees: withDoubts(7, 2, 4, 6),
    replies: says(["UNREADABLE"]),
  });
  await check.read();
  expect(state().reading!.pages[0]!.results.O3).toMatchObject({ ok: false });
  expect(times(render(state()), again)).toBe(0);
});

test("5. S53.6 S50.8 after a reload in the middle of a new photo, its doubtful rows still get their second look", async () => {
  const opened = await readingCheck([wholePhoto("a.jpg")], {
    replies: says([ofAi(part(1, 5))]),
  });
  await opened.check.read();
  await opened.check.leaveFirstLook();
  opened.plan.sees = () => "hang";
  void opened.check.retake(1, [wholePhoto("better.jpg")]);
  await vi.waitFor(() =>
    expect(opened.state().reading!.now?.stage).toBe("device"),
  );
  opened.check.close();
  opened.plan.sees = withDoubts(5, 2);
  const { state } = await openAgain(opened);
  await vi.waitFor(() => expect(state().busy).toBe(false));
  expect(reads(opened.sent)).toBe(1);
  expect(render(state())).toContain(secondLook.open);
});

test("5. S53.6 pages that are read later get their second look too", async () => {
  const { check, state, plan, sent } = await readingCheck(
    [wholePhoto("a.jpg"), wholePhoto("b.jpg")],
    {
      sees: (_, picture) =>
        picture.includes("b.jpg") ? "hang" : pageWithRows(6, 10),
      replies: says([ofAi(part(1, 5))]),
    },
  );
  void check.read();
  await vi.waitFor(() =>
    expect(state().reading?.now).toMatchObject({ stage: "device", page: 2 }),
  );
  await check.stopReading();
  // Nothing was looked at again, so nothing is said to have failed.
  expect(render(state())).not.toContain(secondLook.failed.text);
  await check.leaveFirstLook();
  plan.sees = (reader, picture, count) =>
    picture.includes("b.jpg")
      ? (withDoubts(5, 2)(reader, picture, count) as never)
      : pageWithRows(6, 10);
  await check.readRest();
  expect(reads(sent)).toBe(1);
  expect(state().reading!.bill.firstLookLeft).toBe(false);
});

test.each(["DAILY_LIMIT", "BUSY"] as const)(
  "6. S50.2 AI is at %s and an older look failed: at most one button to try again",
  async (code) => {
    const { check, state, plan } = await readingCheck([wholePhoto("a.jpg")], {
      sees: withDoubts(5, 2),
      replies: says(["UNREADABLE"]),
    });
    await check.read();
    plan.sees = noText;
    plan.replies = says([{ code, retryAfterSeconds: 3600 }]);
    await check.addMorePages();
    await check.addFiles([wholePhoto("b.jpg")]);
    await check.read();
    const shown = render(state());
    expect(state().reading!.bill.noHelp).toMatchObject({ code });
    expect(shown).toContain(secondLook.failed.heading);
    expect(times(shown, again)).toBe(code === "BUSY" ? 1 : 0);
  },
);

test("7. S42.5 a mark stays with its point when AI finds a row above it", async () => {
  const letter = (x: number) => "ABCDEFGHIJ"[x];
  const amount = (x: number) =>
    x === 5 || x === 6 ? `${2 * x + 57}7.35` : `${2 * x}0.00`;
  const numbers = [1, 2, 3, 4, 5, 6, 7, 8];
  const page = (isBad: boolean) =>
    pageOf([
      {
        ...{ no: "#", name: "Particulars", qty: "Qty" },
        ...{ rate: "Rate", amount: "Amount" },
      },
      "CONSUMABLES",
      ...numbers.map((x) => ({
        no: String(x),
        name: `Gauze Swab ${letter(x)}`,
        qty: "2",
        rate: `${x}0.00`,
        amount: x === 2 && isBad ? "940.00" : amount(x),
      })),
    ]);
  const row = (x: number) => ({
    ...part(1, 1).rows[0]!,
    serial: x as number | null,
    text: `Gauze Swab ${letter(x)}`,
    qty: "2",
    rate: `${x}0.00`,
    amount: amount(x),
  });
  const { check, state, plan } = await readingCheck([wholePhoto("a.jpg")], {
    sees: (reader) => page(reader === "tesseract"),
    replies: says([
      "UNREADABLE",
      ofAi({ ...part(1, 1), rows: numbers.map(row) }),
    ]),
  });
  await check.read();
  await check.leaveFirstLook();
  const points = () => {
    const { bill, pages } = state().reading!;
    return judge(bill, pages, items)!.findings;
  };
  const named = (name: string) =>
    points().find(({ key }) => key.toLowerCase().endsWith(name))!;
  const last = named("swab g");
  expect(last.lineIds).toEqual(["1.6"]);
  await check.mark(markKeys(last), "ask");
  const cotton = {
    ...row(1),
    ...{ serial: null, text: "Cotton Roll", qty: "1" },
    ...{ rate: "7.00", amount: "7.00" },
  };
  plan.replies = says([
    ofAi({
      ...part(1, 1),
      rows: [row(1), cotton, ...numbers.slice(1).map(row)],
    }),
  ]);
  await check.tryAgain();
  expect(named("swab f").lineIds).toEqual(["1.6"]);
  const marks = state().reading!.bill.marks!;
  expect(markOf(marks, named("swab f"))).toBeUndefined();
  expect(markOf(marks, named("swab g"))).toBe("ask");
  // Another photo of the page can have another row in that place.
  await check.retake(1, [wholePhoto("better.jpg")]);
  expect(
    Object.keys(state().reading!.bill.marks!).filter((key) =>
      key.includes("@"),
    ),
  ).toEqual([]);
});

test("8. S53.5 while the item list is on its way, a photo bill is not said to be unchecked", () => {
  for (const bill of [{}, { firstLookLeft: true }])
    expect(
      show(pagesOf("bill-013"), bill, { items: null, busy: true }),
    ).not.toContain(wording.firstLook.photos);
});

test("9. S52.4 the check is not finished, and AI is at a limit: it says that no point is shown yet", () => {
  const pages = pagesOf("bill-025").map((page) => ({ ...page, asked: true }));
  const shown = show(pages, {
    ...failedLook(pages),
    firstLookLeft: true,
    noHelp: { code: "DAILY_LIMIT", from: null, all: true },
  });
  expect(shown).toContain(secondLook.notFinished);
  expect(shown).toContain(secondLook.failed.noPoints);
  expect(shown).toContain(wording.firstLook.notChecked.day);
  expect(shown).not.toContain(again);
});

test("9. S48.5 S52.4 a row that the family set right is no longer one that failed", async () => {
  const { check, state } = await readingCheck([wholePhoto("a.jpg")], {
    sees: withDoubts(5, 2),
    replies: says(["UNREADABLE"]),
  });
  await check.read();
  await check.leaveFirstLook();
  expect(render(state())).toContain(secondLook.failed.heading);
  const { bill, pages } = state().reading!;
  const line = toBill(bill, pages, items).pages[0]!.lines[1]!;
  const { qty } = typedOf(line);
  const done = lineEdit(pages[0]!, line, {
    ...typedOf(line),
    qty: `${Number(qty) + 1}`,
    amount: "4.50",
    rate: "1.50",
  });
  if (!("edit" in done)) throw new Error("not a correction");
  await check.saveLine(done.edit);
  const shown = render(state());
  expect(shown).not.toContain(secondLook.failed.heading);
  expect(shown).not.toContain(secondLook.notFinished);
  // S52.4: all of the checks were finished.
  expect(shown).toContain(checkScreen.none);
});
