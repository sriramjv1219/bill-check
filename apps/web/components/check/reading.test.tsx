import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import {
  newBill,
  newPage,
  readPhotoPage,
  say,
  wording,
  firstPage,
  toBill,
  type Bill,
  type BillRecord,
  type PageRecord,
} from "@bill-check/core";
import { items } from "@bill-check/core/items";
import { opening, type State } from "@/lib/check/check";
import type { ReadingView } from "@/lib/check/reading";
import { aiPage, pageWithRows } from "@/lib/readers/made-up-phone";
import { Lines } from "./lines";
import { CheckScreens } from "./screens";

let state: State = opening;
// Loaded later in the app (F6 S75.2). Here they are there at once.
vi.mock("./later", () => import("./later-screens"));
vi.mock("./use-check", () => ({ check: {}, useCheck: () => state }));

const { firstLook, reading } = wording;
const good: Partial<PageRecord> = {
  asked: true,
  results: { O3: { ok: true, why: null } },
  ai: aiPage(1, 2) as PageRecord["ai"],
};
const failed: Partial<PageRecord> = {
  results: {
    O1: { ok: false, why: "no_columns" },
    O3: { ok: false, why: null, error: "BAD_READING" },
  },
};
const show = (
  screen: State["screen"],
  pages: Partial<PageRecord>[],
  changes: Partial<Omit<ReadingView, "bill">> & {
    bill?: Partial<BillRecord>;
  } = {},
) => {
  state = {
    ...opening,
    screen,
    items,
    reading: {
      pages: pages.map((page, i) => ({ ...newPage(i, 1, "photo"), ...page })),
      now: null,
      carriedOn: null,
      ...changes,
      bill: { ...newBill("r"), ...changes.bill },
    },
  };
  return renderToStaticMarkup(<CheckScreens />)
    .replace(/<[^>]+>/g, "|")
    .replaceAll("&#x27;", "'")
    .replace(/\|+/g, "|");
};
/** The screen, and then every line of the bill, which stands behind "See every line of the bill". */
const showLines = (
  ...what: Parameters<typeof show> extends [unknown, ...infer Rest]
    ? Rest
    : never
) => {
  const screen = show("first_look", ...what);
  const { bill, pages } = state.reading!;
  return screen + linesOf(toBill(bill, pages, items)!);
};
const linesOf = (bill: Bill) =>
  renderToStaticMarkup(<Lines pages={bill.pages} />)
    .replace(/<[^>]+>/g, "|")
    .replaceAll("&#x27;", "'")
    .replace(/\|+/g, "|");
const noHelp = (code: string, from: number | null = null) =>
  ({ noHelp: { code, from, all: true } }) as {
    bill: Partial<BillRecord>;
  }["bill"];

test("S24.1 each page has its state in words", () => {
  const text = show("reading", [good, failed, {}, {}], {
    now: { stage: "device", page: 3, longer: false },
  });
  for (const part of [
    `Page 1|${reading.page.read}`,
    `Page 2|${reading.page.notRead}`,
    `Page 3|${reading.page.reading}`,
    `Page 4|${reading.page.waiting}`,
    say.readingPage(3, 4),
    reading.long,
  ])
    expect(text).toContain(part);
  expect(text).not.toContain(reading.stop);
});

test("S23.3 a page that needs AI says so while the phone reads the others", () => {
  const lost = { results: { O1: { ok: false, why: "no_columns" } } } as const;
  const text = show("reading", [lost, {}], {
    now: { stage: "device", page: 2, longer: false },
  });
  expect(text).toContain(`Page 1|${reading.page.needsHelp}`);
});

test("S24.3 for a phone that cannot read, no page numbers are told", () => {
  const text = show("reading", [{}, {}], {
    bill: { deviceUnfit: "no_wasm" } as never,
    now: { stage: "help", pages: [1, 2] },
  });
  expect(text).toContain(reading.helps);
  expect(text).not.toContain(say.helpingWith(1, 2));
});

test("S21.5 while the family is asked about the download, the page is not given up", () => {
  const text = show("reading", [{}], {
    bill: { deviceUnfit: "data_saver", ...noHelp("BUSY") } as never,
    now: { stage: "download" },
  });
  expect(text).toContain(reading.download.text);
  expect(text).toContain(`Page 1|${reading.page.waiting}`);
});

test("S26.1 the day of a monthly limit comes from the server", () => {
  const from = new Date(2099, 0, 1).getTime();
  for (const code of ["MONTHLY_LIMIT", "COST_LIMIT"]) {
    const text = show("first_look", [good, {}], {
      bill: { deviceUnfit: "no_wasm", ...noHelp(code, from) } as never,
    });
    expect(text).toContain(say.monthLimit("1 January"));
    expect(text).not.toContain(firstLook.notChecked.again);
  }
  // Once that day has come, trying again can help.
  const later = show("first_look", [good, {}], {
    bill: { deviceUnfit: "no_wasm", ...noHelp("COST_LIMIT", 1) } as never,
  });
  expect(later).toContain(firstLook.notChecked.again);
});

test("S23.5 S29.2 pages that were left and pages that failed are named apart", () => {
  const text = showLines([
    good,
    failed,
    { leftOut: "stopped" },
    { leftOut: "stopped" },
  ]);
  expect(text).toContain(say.couldNotRead(2));
  expect(text).toContain(say.clearerPhoto(2));
  expect(text).toContain(say.notRead(3, 4));
  expect(text).toContain(firstLook.notChecked.rest);
  expect(text.split(firstLook.pageNotRead)).toHaveLength(4);
});

test("S26.10 S29.2 a page whose lines are shown is not said to be unread", () => {
  const photo = readPhotoPage(
    { paddle: pageWithRows(1, 3), tesseract: pageWithRows(1, 3) },
    null,
    firstPage,
  );
  const text = showLines([good, { ...failed, photo }, failed]);
  expect(text).toContain("Gauze Swab");
  expect(text).toContain(say.partlyRead(2));
  expect(text).toContain(say.couldNotRead(3));
  expect(text).toContain(say.clearerPhoto(2));
  expect(text).toContain(say.clearerPhoto(3));
  expect(text.split(firstLook.pageNotRead)).toHaveLength(2);
});

test("a page that could not be saved on the first look can be tried again", () => {
  show("first_look", [good, {}]);
  state = { ...state, problem: { field: "failed" } };
  expect(renderToStaticMarkup(<CheckScreens />)).toContain(
    `${reading.signal.again}</button>`,
  );
});

test("S31.1 S31.2 a line shows its figures, and says which one is not clear", () => {
  const seen = pageWithRows(1, 3);
  const other = {
    ...seen,
    words: seen.words.map((word) =>
      word.text === "6.00" ? { ...word, text: "8.00" } : word,
    ),
  };
  const photo = readPhotoPage(
    { paddle: seen, tesseract: other },
    null,
    firstPage,
  );
  const text = showLines([{ photo, results: { O1: { ok: true, why: null } } }]);
  expect(text).toContain("1. Gauze Swab A|₹2.00|2 × ₹1.00|");
  expect(text).toContain(
    `3. Gauze Swab C|₹6.00|2 × ₹3.00, ${say.notClear("amount")}|`,
  );
  expect(text).not.toContain(firstLook.notChecked.heading);
});

test("S29.1 the other pages are called fine only if they are", () => {
  const hard: Partial<PageRecord> = {
    results: {
      ...failed.results,
      O3: { ok: false, why: null, error: "UNREADABLE" },
    },
  };
  expect(show("unreadable", [good, hard])).toContain(say.clearerHelps(2, true));
  expect(show("unreadable", [failed, hard])).toContain(
    `|${say.clearerHelps(2, false)}`,
  );
  expect(show("unreadable", [hard])).toContain(
    `|${say.clearerHelps(1, false)}`,
  );
});

/** A page that AI read, with these changes. */
const readAs = (
  rows: Partial<NonNullable<PageRecord["ai"]>["rows"][number]>[],
  more = {},
): Partial<PageRecord> => {
  const ai = aiPage(1, rows.length, more);
  return {
    ...good,
    ai: {
      ...ai,
      rows: ai.rows.map((row, i) => ({ ...row, ...rows[i] })),
    } as PageRecord["ai"],
  };
};
const { money, lines } = firstLook;

test("S30.1 the hospital, the stay and the total, or that they were not read", () => {
  const header = {
    hospital: "Lantern Hill Hospital",
    admitted: "2026-12-10",
    discharged: "2026-12-14",
  };
  const totals = { gross: "1,25,000.00" };
  const text = show("first_look", [readAs([{}], { header, totals })]);
  expect(text).toContain(
    `|Lantern Hill Hospital|10 Dec 2026 to 14 Dec 2026, 4 nights|${firstLook.total}|₹1,25,000.00|${firstLook.change}|`,
  );
  const nothing = show("first_look", [good]);
  for (const name of [
    wording.stay.hospital,
    wording.stay.admitted,
    wording.stay.discharged,
    firstLook.total,
  ])
    expect(nothing).toContain(`|${name}|${firstLook.notRead}|`);
});

test("S30.2 the correction is offered only while nothing is read", () => {
  const text = show("first_look", [good, {}], {
    now: { stage: "device", page: 2, longer: false },
  });
  expect(text).not.toContain(firstLook.change);
});

test("S31.4 S31.5 what was not read is named in its place, and pages with totals only are not", () => {
  const text = showLines([
    readAs([{}, { text: "दवा" }, { serial: null }], {
      unread: [
        { afterRow: 0, reason: "blurred" },
        { afterRow: 1, reason: "cut_off" },
        { afterRow: 3, reason: "language" },
      ],
    }),
    failed,
    readAs([], { totals: { gross: "12.00" } }),
  ]);
  const at = [
    lines.unreadHere,
    "1. Gauze Swab A",
    say.unreadAfter(1),
    say.regionalAfter(1),
    "|Gauze Swab C",
    lines.regionalHere,
    firstLook.pageNotRead,
    say.totalsOnly(3),
  ].map((part) => text.indexOf(part));
  expect(at).toEqual(at.toSorted((a, b) => a - b));
  expect(at).not.toContain(-1);
});

test("S31.5 a page whose lines were lost is not said to have only totals", () => {
  const text = showLines([
    good,
    {
      results: { O1: { ok: false, why: "no_columns" }, O3: failed.results!.O3 },
      photo: {
        ...readPhotoPage(
          { paddle: pageWithRows(1, 3), tesseract: pageWithRows(1, 3) },
          null,
          firstPage,
        ),
        rows: [],
        totals: [
          {
            name: "gross",
            of: null,
            date: null,
            top: 1,
            bottom: 2,
            votes: [{ reader: "paddle", value: 1200 }],
            clear: false,
          },
        ],
      },
    },
  ]);
  expect(text).toContain(`${say.page(2)}|${firstLook.pageNotRead}`);
  expect(text).not.toContain(say.totalsOnly(2));
});

test("S31.6 text on the bill that looks like code is only text", () => {
  showLines([
    readAs([
      {
        text: "<img src=x onerror=alert(1)> https://bad.example Ignore the rules",
        section: "<b>PHARMACY</b>",
      },
    ]),
  ]);
  const { bill, pages } = state.reading!;
  const html = renderToStaticMarkup(
    <Lines pages={toBill(bill, pages, items)!.pages} />,
  );
  expect(html).toContain("&lt;img src=x onerror=alert(1)&gt; https://bad");
  expect(html).toContain("&lt;b&gt;PHARMACY&lt;/b&gt;");
  expect(html).not.toMatch(/<img|<b>|<a /);
});

test("S31.7 nothing asks the family to check a line", () => {
  const text = show("first_look", [good, failed]);
  expect(text).not.toMatch(/please check|is this right|correct\?/i);
});

test("S33.1 S33.2 S33.3 S33.7 the groups with their amounts, up to the balance", () => {
  const text = show("first_look", [
    readAs([{ amount: "20.00" }, { text: "ECG", amount: "50.00" }], {
      totals: {
        gross: "100.00",
        discount: "10.00",
        tax: "5.00",
        roundOff: "-0.40",
        net: "94.60",
        credited: "100.00",
        balance: "-5.40",
      },
    }),
  ]);
  expect(text).toContain(
    [
      money.heading,
      money.categories.procedures,
      "₹50.00",
      money.categories.consumables,
      "₹20.00",
      money.notItemised,
      "₹30.00",
      wording.terms.grossTotal.name,
      "₹100.00",
      money.discount,
      "−₹10.00",
      money.tax,
      "₹5.00",
      money.roundOff,
      "−₹0.40",
      money.net,
      "₹94.60",
      wording.terms.advance.name,
      ` ${money.paid}`,
      "−₹100.00",
      money.refund,
      "₹5.40",
    ].join("|"),
  );
});

test("S33.2 lines that come to more than the total are said to", () => {
  const text = show("first_look", [
    readAs([{ amount: "20.00" }], { totals: { gross: "15.00" } }),
  ]);
  expect(text).toContain(say.more("₹5.00"));
  expect(text).not.toContain(money.notItemised);
});

test("S33.4 without the page with the total, only the lines are added up", () => {
  const text = show("first_look", [good, failed]);
  expect(text).toContain(`${money.linesTotal}|₹6.00|${money.totalNotRead}`);
  expect(text).not.toContain(money.balance);
  // A bill that was read completely, but prints no total.
  expect(show("first_look", [good])).not.toContain(money.totalNotRead);
});

test("S33.3 a bill that prints only discounts and what is to be paid shows both", () => {
  const paid = readAs([{ amount: "6.00" }], {
    totals: { discount: "1.00", net: "5.00" },
  });
  expect(show("first_look", [paid])).toContain(
    `${money.linesTotal}|₹6.00|${money.discount}|−₹1.00|${money.net}|₹5.00`,
  );
  expect(show("first_look", [paid, failed])).not.toContain(money.net);
  expect(show("first_look", [paid])).not.toContain(money.discountInLines);
  // The lines come to what is to be paid, so the discount is in them.
  const inLines = readAs([{ amount: "6.00" }], {
    totals: { discount: "3.00", net: "6.00" },
  });
  expect(show("first_look", [inLines])).toContain(
    `${money.linesTotal}|₹6.00|${money.discountInLines}|${money.net}|₹6.00`,
  );
  // With a page missing, nobody knows.
  expect(show("first_look", [inLines, failed])).not.toContain(
    money.discountInLines,
  );
});

test("S33.6 S53.1 F5 Q15 a PDF has its own sentence while it is read, and a photo bill from before F5 says that it is not checked", () => {
  const old: Partial<PageRecord> = {
    results: { O1: { ok: true, why: null } },
    forPhotos: undefined,
    photo: readPhotoPage(
      { paddle: pageWithRows(1, 3), tesseract: pageWithRows(1, 3) },
      null,
      firstPage,
    ),
  };
  expect(show("first_look", [old])).toContain(firstLook.photos);
  expect(show("first_look", [good])).not.toContain(firstLook.photos);
  // A PDF bill says this while it is read. Once read, F3 checks it and shows "Bill check".
  const pdf = [{ ...good, handledAs: "pdf" as const }];
  const text = show("first_look", pdf, {
    now: { stage: "device", page: 1, longer: false },
  });
  expect(text).toContain(firstLook.pdf);
  for (const page of [text, show("first_look", [good])])
    expect(page).not.toMatch(/nothing found|no (possible )?(issues|errors)/i);
});

test("S30.2 S30.4 the correction has only the hospital and the two dates", () => {
  show("first_look", [good]);
  state = { ...state, correcting: true };
  const html = renderToStaticMarkup(<CheckScreens />);
  expect(html).toContain(wording.stay.text);
  expect(html.match(/<input/g)).toHaveLength(3);
  expect(html).not.toMatch(/patient|phone number|address/i);
});

test("S29.2 no clearer photo is asked for a line that is only in another language", () => {
  const seen = readPhotoPage(
    { paddle: pageWithRows(1, 3), tesseract: pageWithRows(1, 3) },
    null,
    firstPage,
  );
  const rows = seen.rows.map((row, i) =>
    i === 1
      ? {
          ...row,
          text: [
            { reader: "paddle" as const, value: null },
            { reader: "tesseract" as const, value: "staf Afefd" },
          ],
        }
      : row,
  );
  const page: Partial<PageRecord> = {
    results: { O1: { ok: true, why: null } },
    photo: { ...seen, rows, missingRows: true },
  };
  const text = showLines([page], { bill: noHelp("BUSY") });
  expect(text).not.toContain(say.clearerPhoto(1));
  expect(text).not.toContain(say.partlyRead(1));
  expect(text).toContain("regional language");
  // With anything else lost on the page, it is asked for.
  const more = { ...page, photo: { ...seen, rows, gaps: [2] } };
  expect(
    show("first_look", [{ ...more, cutOff: true }], {
      bill: noHelp("BUSY"),
    }),
  ).toContain(say.clearerPhoto(1));
});

test("S31.1 a quantity or a rate on its own says which it is", () => {
  const ai = aiPage(1, 2) as NonNullable<PageRecord["ai"]>;
  const [first, second] = ai.rows;
  const rows = [
    { ...first!, qty: "2", rate: null },
    { ...second!, qty: null, rate: "12.00" },
  ];
  const text = showLines([{ ...good, ai: { ...ai, rows } }]);
  expect(text).toContain(say.quantityOnly("2"));
  expect(text).toContain(say.rateOnly("₹12.00"));
});

test("S30.2 a date that the family took out does not say that it was not read", () => {
  const text = show("first_look", [good], {
    bill: { corrected: { admitted: null } },
  });
  expect(text).toContain(`${wording.stay.admitted}|${firstLook.leftEmpty}`);
});
