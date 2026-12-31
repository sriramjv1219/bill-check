import {
  firstPage,
  newBill,
  newPage,
  readPdfPage,
  readPhotoPage,
  runChecks,
  toBill,
  toCheckBill,
  type Carry,
  type PageRecord,
} from "@bill-check/core";
import { items } from "@bill-check/core/items";
import { existsSync } from "node:fs";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, test } from "vitest";
import { readPdfText } from "@/lib/readers/pdf-text";
import { answer, answers, billBytes, billPath } from "./bills";
import { pagesOfPdf } from "./check-bills";
import { photosOf } from "./photo-bills";
import { loadReadings, readersNow } from "./readings";

const problems = [
  "missing-numbered",
  "missing-rows",
  "missing-silent",
  "repeated",
  "order-numbered",
  "order-rows",
  "order-unknown",
  "two-bills",
  "two-bills-restart",
  "three-bills",
  "summary",
  "not-a-bill",
];
const lookAlikes = [
  "complete",
  "look-order",
  "look-interim-number",
  "look-misread-number",
  "look-receipts",
  "look-same-number",
  "look-annexure-unnumbered",
  "look-no-rate",
  "look-names-amounts",
  "look-section-numbers",
  "look-front-summary",
  "look-annexure",
  "look-same-days",
];

describe("S65.1 the made-up bills of F4", () => {
  const keys = answers("pages");

  test("every page problem and look-alike is there, as PDF and as photos", () => {
    expect(keys.map(({ bill }) => bill).sort()).toEqual(
      [...problems, ...lookAlikes]
        .flatMap((name) => [`${name}-pdf`, `${name}-photo`])
        .sort(),
    );
  });

  test("every file is there, and every photo has been read", () => {
    const { readers, pages: read } = loadReadings("pages");
    expect(readers).toEqual(readersNow());
    for (const key of keys)
      for (const file of key.files) {
        expect(existsSync(billPath(file)), file).toBe(true);
        if (key.kind !== "pdf") expect(read.has(file), file).toBe(true);
      }
  });

  /** What the app reads from the PDF files of a bill: the printed number of each page, and why a page is not read. */
  async function readPdf(name: string) {
    let carry: Carry = firstPage;
    const pages = [];
    for (const file of answer(name).files) {
      const task = pdfjs.getDocument({ data: billBytes(file), verbosity: 0 });
      const pdf = await task.promise;
      for (let n = 1; n <= pdf.numPages; n++) {
        const text = await readPdfText(await pdf.getPage(n), pdfjs.OPS);
        const reading = readPdfPage(text, carry);
        ({ carry } = reading);
        pages.push(reading);
      }
      await task.destroy();
    }
    return pages;
  }

  test("the app reads the page numbers and every page of the PDF bills", async () => {
    // Rows that skip or repeat over the end of a page make the page unread today. F4 changes that.
    const notYet = ["missing-numbered", "missing-rows", "repeated"];
    for (const name of [...problems, ...lookAlikes]) {
      const pages = await readPdf(`${name}-pdf`);
      expect(pages.length, name).toBe(answer(`${name}-pdf`).pages);
      if (name.startsWith("order-") || notYet.includes(name)) continue;
      expect(
        pages.map((page) => page.why ?? null),
        name,
      ).toEqual(pages.map(() => null));
    }
    const numbers = await readPdf("missing-numbered-pdf");
    expect(numbers.map(({ page }) => page.printedPage)).toEqual([1, 3]);
  }, 60_000);

  test("both photo readers read the page numbers", () => {
    const { pages } = loadReadings("pages");
    const numbersOf = (name: string) =>
      answer(`${name}-photo`).files.map((file) => {
        const seen = pages.get(file)!;
        return readPhotoPage(seen, seen.ink, firstPage).headers.map(
          ({ page }) => page.printedPage,
        );
      });
    expect(numbersOf("missing-numbered")).toEqual([
      [1, 1],
      [3, 3],
    ]);
    expect(numbersOf("order-numbered")).toEqual([
      [3, 3],
      [1, 1],
      [2, 2],
    ]);
  });

  /** The pages of a photo bill, as the phone keeps them after it read them. */
  const photoPages = (name: string): PageRecord[] =>
    photosOf(answer(name), "pages").map(({ reading }, i) => ({
      ...newPage(i + 1, 1, "photo"),
      photo: reading,
      results: {
        O1: { ok: !reading.missingRows && !reading.why, why: reading.why },
      },
    }));

  test.each(lookAlikes.flatMap((name) => [`${name}-pdf`, `${name}-photo`]))(
    "no check gives a point on %s, and every row is read",
    async (name) => {
      const key = answer(name);
      const pages =
        key.kind === "pdf" ? await pagesOfPdf(key.files[0]!) : photoPages(name);
      const bill = toBill(newBill("test"), pages, items);
      expect(bill.pages.map(({ lines }) => lines.length)).toEqual(
        pages.map(
          (_, i) => key.lines.filter(({ page }) => page === i + 1).length,
        ),
      );
      expect(
        runChecks(toCheckBill(newBill("test"), pages, items)!).findings,
      ).toEqual([]);
    },
    60_000,
  );
});
