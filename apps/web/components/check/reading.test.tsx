import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import {
  newBill,
  newPage,
  readPhotoPage,
  say,
  wording,
  firstPage,
  type BillRecord,
  type PageRecord,
} from "@bill-check/core";
import { opening, type State } from "@/lib/check/check";
import type { ReadingView } from "@/lib/check/reading";
import { aiPage, pageWithRows } from "@/lib/readers/made-up-phone";
import { CheckScreens } from "./screens";

let state: State = opening;
vi.mock("./use-check", () => ({ check: {}, useCheck: () => state }));

const { firstLook, reading } = wording;
const good: Partial<PageRecord> = {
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
  changes: Partial<ReadingView> & { bill?: Partial<BillRecord> } = {},
) => {
  state = {
    ...opening,
    screen,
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
    .replace(/\|+/g, "|");
};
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
  const text = show("first_look", [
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
  const text = show("first_look", [good, { ...failed, photo }, failed]);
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

test("a line shows its figures, and says if they are not clear", () => {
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
  const text = show("first_look", [
    { photo, results: { O1: { ok: true, why: null } } },
  ]);
  expect(text).toContain("Gauze Swab A|₹2.00|2 × ₹1.00|");
  expect(text).toContain(
    `Gauze Swab C|₹6.00|2 × ₹3.00, ${firstLook.notClear}|`,
  );
  expect(text).toContain(firstLook.photos);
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
