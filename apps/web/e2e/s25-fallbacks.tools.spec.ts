import type { PageText, StepResult, Why } from "@bill-check/core";
import { say, wording } from "@bill-check/core";
import type { Forced } from "../lib/test-tools/forced";
import type { MadeUp } from "./made-up-files";
import {
  answer,
  anyPage,
  atFirstLook,
  billFile,
  force,
  keepAllPages,
  goodPhotos,
  pagesNow,
  pass,
  readBill,
  readingsOf,
  takeSent,
} from "./bills";
import { expect, test } from "./support";

// S25.4: each thing that can fail is made to fail in the browser. The page goes on as the design says, for the right
// reason, and the family reads only the approved sentence.

const [photo] = goodPhotos(1) as [MadeUp];
const pdf = billFile("only-a-grand-total.pdf");
const bill = billFile("bill-011.pdf");
const allPages = Array.from(
  { length: answer("bill-011").pages },
  (_, i) => i + 1,
);
const readings = readingsOf([photo]);
const [reading] = Object.values(readings);
const nothing = { words: [], shape: 0.7 };
/** Neither reader saw one row, although it is on the photo. */
const incomplete = (() => {
  const { paddle, tesseract, ink } = reading!;
  const lines = answer("bill-050").lines.filter(({ page }) => page === 1);
  // A row in the middle whose name the reader saw in one piece.
  const names = lines.slice(5, -5).map(({ item }) => item);
  const { top } = paddle.words.find(({ text }) => names.includes(text))!;
  const without = ({ words, shape }: PageText) => ({
    shape,
    words: words.filter((word) => Math.abs(word.top - top) > 1),
  });
  return { paddle: without(paddle), tesseract: without(tesseract), ink };
})();

const ok = { ok: true, why: null };
const failed = (why: Why | null): StepResult => ({ ok: false, why });
const byAi = ["sessions", "allowance", "read"];

type Case = {
  file: MadeUp;
  forced: Forced;
  /** The steps of the first page. */
  results: Record<string, StepResult>;
  why: Why[];
  says: string | null;
  sent: string[];
  /** A sentence that the first screen keeps. */
  shows?: string;
};
const cases: Record<string, Case> = {
  "a PDF page without columns": {
    file: bill,
    forced: { pdf: "no columns" },
    results: { P1: failed("no_columns"), P2: ok },
    why: ["no_columns"],
    says: say.helpingWith(...allPages),
    sent: byAi,
  },
  "an incomplete PDF page": {
    file: bill,
    forced: { pdf: "a row is missing" },
    results: { P1: failed("incomplete_text"), P2: ok },
    why: ["incomplete_text"],
    says: null,
    sent: byAi,
  },
  "PDF rules that crash": {
    file: pdf,
    forced: { pdf: "the rules crash" },
    results: { P1: failed("pdf_failed"), P2: ok },
    why: ["pdf_failed"],
    says: say.helpingWith(1),
    sent: byAi,
  },
  "pdf.js without text": {
    file: pdf,
    forced: { pdf: "no text", readings: anyPage(photo.name) },
    results: { P1: failed(null), O1: ok },
    why: [],
    says: null,
    sent: [],
  },
  "pdf.js with an error": {
    file: pdf,
    forced: { pdf: "error", readings: anyPage(photo.name) },
    results: { P1: failed(null), O1: ok },
    why: [],
    says: null,
    sent: [],
  },
  "AI help on a PDF page that fails": {
    file: pdf,
    forced: {
      pdf: "the rules crash",
      say: { 1: "BAD_READING" },
      readings: anyPage(photo.name),
    },
    results: {
      P1: failed("pdf_failed"),
      P2: { ...failed(null), error: "BAD_READING" },
      O1: ok,
    },
    why: ["pdf_failed"],
    shows: say.pdfNotChecked(1),
    says: say.helpingWith(1),
    sent: [...byAi, "read"],
  },
  "AI help on a PDF page that is cut off": {
    file: pdf,
    forced: {
      pdf: "the rules crash",
      say: { 1: "PAGE_CUT_OFF" },
      readings: anyPage(photo.name),
    },
    results: {
      P1: failed("pdf_failed"),
      P2: { ...failed(null), error: "BAD_READING" },
      O1: ok,
    },
    why: ["pdf_failed"],
    shows: say.pdfNotChecked(1),
    says: say.helpingWith(1),
    sent: byAi,
  },
  "no WebAssembly or SIMD": {
    file: photo,
    forced: { lacks: "no_wasm" },
    results: { O3: ok },
    why: ["device_unfit"],
    says: wording.reading.helps,
    sent: byAi,
  },
  "low memory": {
    file: photo,
    forced: { lacks: "low_memory" },
    results: { O3: ok },
    why: ["device_unfit"],
    says: wording.reading.helps,
    sent: byAi,
  },
  "PaddleOCR crashes": {
    file: photo,
    forced: { readings, readers: { paddle: "crash" } },
    results: { O1: failed("reader_failed"), O3: ok },
    why: ["reader_failed"],
    says: say.helpingWith(1),
    sent: byAi,
  },
  "tesseract.js crashes": {
    file: photo,
    forced: { readings, readers: { tesseract: "crash" } },
    results: { O1: failed("reader_failed"), O3: ok },
    why: ["reader_failed"],
    says: say.helpingWith(1),
    sent: byAi,
  },
  "both readers crash": {
    file: photo,
    forced: { readings, readers: { paddle: "crash", tesseract: "crash" } },
    results: { O1: failed("reader_failed"), O3: ok },
    why: ["reader_failed"],
    says: say.helpingWith(1),
    sent: byAi,
  },
  "no columns in a photo": {
    file: photo,
    forced: {
      readings: { "?": { paddle: nothing, tesseract: nothing, ink: null } },
    },
    results: { O1: failed("no_columns"), O3: ok },
    why: ["no_columns"],
    says: say.helpingWith(1),
    sent: byAi,
  },
  "a missing row in a photo": {
    file: photo,
    forced: { readings: { "?": incomplete } },
    results: { O3: ok },
    why: ["missing_rows"],
    says: say.helpingWith(1),
    sent: byAi,
  },
};

for (const [
  name,
  { file, forced, results, why, says, sent, shows },
] of Object.entries(cases))
  test(`S25.4 S25.6 ${name}`, async ({ page, watch, baseURL }) => {
    const seen: string[] = [];
    await page.exposeFunction("saw", (text: string) => void seen.push(text));
    await page.addInitScript(() =>
      addEventListener("DOMContentLoaded", () =>
        new MutationObserver(() =>
          (window as unknown as { saw: (text: string) => void }).saw(
            document.querySelector("main")?.textContent ?? "",
          ),
        ).observe(document, {
          subtree: true,
          childList: true,
          characterData: true,
        }),
      ),
    );
    await force(page, forced);
    await readBill(page, [file]);
    await atFirstLook(page);

    const pages = await pagesNow(page);
    const [first] = pages;
    expect(first!.results).toMatchObject(results);
    expect(first!.aiWhy).toEqual(why);
    // One request for each page that needed it, and none for the others.
    const asked = takeSent(watch, baseURL!);
    if (pages.length === 1) expect(asked).toEqual(sent);
    else expect(asked.slice(0, sent.length)).toEqual(sent);

    const all = seen.join("\n");
    if (says) expect(all).toContain(says);
    else expect(all).not.toContain(wording.reading.helps);
    if (shows) await expect(page.getByText(shows)).toBeVisible();
    expect(all).not.toMatch(/paddle|tesseract|wasm|crash|failed|[A-Z]_[A-Z]/i);
    await expect(
      page.getByText(wording.firstLook.notChecked.heading),
    ).toBeHidden();
  });

test("S25.4 S23.1 a reader that hangs is stopped after 45 seconds, and AI helps", async ({
  page,
  watch,
  baseURL,
}) => {
  await page.clock.install();
  await force(page, { readings, readers: { tesseract: "hang" } });
  await readBill(page, [photo]);
  await expect(page.getByText(say.readingPage(1, 1))).toBeVisible();
  await pass(page, 40);
  expect(takeSent(watch, baseURL!)).toEqual([]);
  await pass(page, 7);
  await atFirstLook(page);
  expect(await pagesNow(page)).toMatchObject([
    {
      results: { O1: failed("reader_failed"), O3: ok },
      aiWhy: ["reader_failed"],
    },
  ]);
  expect(takeSent(watch, baseURL!)).toEqual(byAi);
});

test("S25.4 a reader that does not start is given up after a minute, and AI helps", async ({
  page,
  watch,
  baseURL,
}) => {
  await page.clock.install();
  await force(page, { readings, readers: { paddle: "no start" } });
  await readBill(page, [photo]);
  await expect(page.getByText(say.readingPage(1, 1))).toBeVisible();
  await pass(page, 62);
  await atFirstLook(page);
  expect(await pagesNow(page)).toMatchObject([
    { results: { O3: ok }, aiWhy: ["device_unfit"] },
  ]);
  expect(takeSent(watch, baseURL!)).toEqual(byAi);
});

test("S25.4 pdf.js without an answer: after 15 seconds the page is read as a photo", async ({
  page,
}) => {
  await page.clock.install();
  await force(page, { pdf: "no answer", readings: anyPage(photo.name) });
  await readBill(page, [pdf]);
  await expect(page.getByText(say.readingPage(1, 1))).toBeVisible();
  await pass(page, 17);
  await atFirstLook(page);
  expect(await pagesNow(page)).toMatchObject([
    { handledAs: "photo", results: { P1: failed(null), O1: ok } },
  ]);
});

test("S25.4 S23.3 too little time: the phone reads what fits, and AI the rest", async ({
  page,
  watch,
  baseURL,
}) => {
  test.setTimeout(60_000);
  await page.clock.install();
  const photos = goodPhotos(6);
  await force(page, { readings: readingsOf(photos), readerTakes: 38_000 });
  // Four of the six are added a second time, so that there are ten.
  await readBill(page, [...photos, ...photos.slice(0, 4)]);
  await pass(page, 260);
  // When the time is up: AI was asked for the four pages that did not fit, and for nothing else.
  const sent = takeSent(watch, baseURL!);
  expect(sent.filter((line) => line === "read")).toHaveLength(4);
  // F4: the pages are asked about before AI is asked about what is doubtful. That is sent after the answers.
  await keepAllPages(page, "same_page", 10_000, true);
  const pages = await pagesNow(page);
  const byPhone = pages.filter(({ results }) => results.O1);
  expect(byPhone).toHaveLength(6);
  for (const { aiWhy, results } of pages.slice(6)) {
    expect(aiWhy).toEqual(["too_slow"]);
    expect(results).toEqual({ O3: ok });
  }
  // Closed first, so that a second look cannot be sent after the requests are taken.
  await page.close();
  takeSent(watch, baseURL!);
});
