import {
  finishPdfPage,
  firstPage,
  layOut,
  readEntries,
  readPdfPage,
  toPaise,
  type Carry,
  type Entry,
  type PageText,
  type PdfReading,
  type ReadRow,
} from "@bill-check/core";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { beforeAll, describe, expect, test } from "vitest";
import {
  answer,
  answers,
  billBytes,
  type Answers,
} from "@/lib/test-tools/bills";
import { readPdfText, type PdfText } from "./pdf-text";

const texts = new Map<string, PdfText[]>();
const pdfs = [...answers("60"), ...answers("more")].filter(
  ({ kind }) => kind === "pdf",
);
const sixty = pdfs.filter(({ bill }) => bill.startsWith("bill-"));

beforeAll(async () => {
  for (const { bill, files } of pdfs) {
    const task = pdfjs.getDocument({
      data: billBytes(files[0]!),
      password: "made-up-1234",
      verbosity: 0,
    });
    const pdf = await task.promise;
    const pages: PdfText[] = [];
    for (let n = 1; n <= pdf.numPages; n++)
      pages.push(await readPdfText(await pdf.getPage(n), pdfjs.OPS));
    texts.set(bill, pages);
    await task.destroy();
  }
}, 60_000);

function readBill(pages: PageText[]): PdfReading[] {
  let carry: Carry = firstPage;
  return pages.map((page) => {
    const reading = readPdfPage(page, carry);
    ({ carry } = reading);
    return reading;
  });
}

const rowsOf = (readings: PdfReading[]) =>
  readings.flatMap(({ page }) => page.rows);

/** Quantity, rate and amount of each row, to compare all of them at once. */
const figures = (rows: ReadRow[]) =>
  rows.map(({ qty, rate, mrp, amount }) => [
    Number(qty),
    toPaise(rate),
    toPaise(mrp),
    toPaise(amount),
  ]);
const printed = ({ lines }: Answers) =>
  lines.map(({ qty, rate, mrp, amount }) => [qty, rate, mrp, amount]);

/** The headings of a table are taken away. */
const headingless = (pages: PdfText[]): PdfText[] =>
  pages.map((page) => {
    const heading = page.words.find(({ text }) =>
      /^(rate|price|unit price)$/i.test(text.trim()),
    );
    return {
      ...page,
      words: page.words.filter(
        ({ top }) => !heading || Math.abs(top - heading.top) > 0.3,
      ),
    };
  });

describe("S19.1 the phone alone reads the 30 made-up PDF bills", () => {
  for (const [name, hide] of [
    ["with their headings", (pages: PdfText[]) => pages],
    ["with the headings hidden", headingless],
  ] as const)
    test(name, () => {
      let names = 0;
      let lines = 0;
      for (const key of sixty) {
        const readings = readBill(hide(texts.get(key.bill)!));
        expect(
          readings.flatMap(({ why }, i) =>
            why ? [`page ${i + 1} ${why}`] : [],
          ),
          key.bill,
        ).toEqual([]);
        const rows = rowsOf(readings);
        expect(figures(rows), key.bill).toEqual(printed(key));
        lines += rows.length;
        names += rows.filter(
          ({ text }, i) => text === key.lines[i]!.item,
        ).length;
        for (const [i, { from, to, section, serial }] of rows.entries()) {
          const line = key.lines[i]!;
          expect([from, to, serial], `${key.bill} row ${i + 1}`).toEqual([
            line.date,
            line.end_date,
            line.no,
          ]);
          expect(section?.toLowerCase()).toBe(line.section.toLowerCase());
        }
      }
      expect(lines).toBe(6470);
      expect(names).toBeGreaterThanOrEqual(0.985 * lines);
    });

  test("with the totals, subtotals, receipts and dates of each bill", () => {
    for (const key of sixty) {
      const readings = readBill(texts.get(key.bill)!);
      const { page } = readings.at(-1)!;
      const { gross, discount, net, advance_credited, balance, receipts } =
        key.totals;
      const money = Object.fromEntries(
        Object.entries(page.totals).map(([name, text]) => [
          name,
          toPaise(text),
        ]),
      );
      expect(money, key.bill).toMatchObject({
        gross,
        net,
        credited: advance_credited,
        balance,
        ...(discount ? { discount } : {}),
      });
      expect(
        page.receipts.map(({ ref, date, amount }) => ({
          no: ref,
          date,
          amount: toPaise(amount),
        })),
        key.bill,
      ).toEqual(receipts);
      expect(readings[0]!.page.header, key.bill).toMatchObject({
        hospital: key.header.hospital,
        admitted: key.header.admitted,
        discharged: key.header.discharged,
      });
      const subtotals = readings.flatMap(({ page }) => page.subtotals);
      for (const [section, amount] of Object.entries(key.subtotals))
        expect(
          subtotals.filter(
            (one) =>
              one.section.toLowerCase() === section.toLowerCase() &&
              toPaise(one.amount) === amount,
          ).length,
          `${key.bill} ${section}`,
        ).toBeGreaterThan(0);
    }
  });
});

test("S19.1 the harder PDF bills: other columns, a ruled table, only a grand total, a summary page", () => {
  for (const name of [
    "no-rate-column",
    "no-rate-no-headings",
    "only-a-grand-total",
    "ruled-table",
    "protected",
    "summary-page",
  ]) {
    const key = answer(name);
    const readings = readBill(texts.get(name)!);
    expect(
      readings.map(({ why }) => why),
      name,
    ).toEqual(readings.map(() => null));
    const rows = rowsOf(readings);
    const noRate = name.startsWith("no-rate");
    expect(figures(rows), name).toEqual(
      printed(key).map(([qty, rate, mrp, amount]) => [
        qty,
        noRate ? null : rate,
        mrp,
        amount,
      ]),
    );
    expect(
      rows.map(({ text }) => text),
      name,
    ).toEqual(key.lines.map(({ item }) => item));
    expect(toPaise(readings.at(-1)!.page.totals.gross ?? null), name).toBe(
      key.totals.gross,
    );
  }
});

describe("S19.3 a reading with a mistake in it is always caught", () => {
  type Row = Extract<Entry, { is: "row" }>;

  /** 100 pages with at least three rows, taken from all 30 bills. */
  const pagesWithRows = () => {
    const found: { where: string; text: PdfText; carry: Carry }[] = [];
    for (const { bill } of sixty) {
      let carry: Carry = firstPage;
      for (const [i, text] of texts.get(bill)!.entries()) {
        const reading = readPdfPage(text, carry);
        if (reading.page.rows.length >= 3)
          found.push({ where: `${bill} page ${i + 1}`, text, carry });
        ({ carry } = reading);
      }
    }
    const step = found.length / 100;
    return Array.from({ length: 100 }, (_, i) => found[Math.floor(i * step)]!);
  };

  const spoil = (
    change: (rows: Row[], entries: Entry[], at: number) => Entry[],
  ) => {
    for (const [i, { where, text, carry }] of pagesWithRows().entries()) {
      const layout = layOut(text, carry);
      const { entries } = readEntries(layout, carry);
      const rows = entries.filter((entry): entry is Row => entry.is === "row");
      expect(finishPdfPage(layout, entries, carry).why, where).toBeNull();
      const spoiled = change(rows, entries, i % (rows.length - 1));
      const { why, page } = finishPdfPage(layout, spoiled, carry);
      expect(why, where).toBe("incomplete_text");
      expect(page.pdfCheck, where).toBe("failed");
    }
  };

  test("a row is left out", () =>
    spoil((rows, entries, at) =>
      entries.filter((entry) => entry !== rows[at]),
    ));

  test("the amounts of two rows are swapped", () =>
    spoil((rows, entries, at) => {
      const [a, b] = [rows[at]!, rows[at + 1]!];
      const amount = (from: Row, to: Row): Row => ({
        ...to,
        figures: { ...to.figures, amount: from.figures.amount },
      });
      return entries.map((entry) =>
        entry === a ? amount(b, a) : entry === b ? amount(a, b) : entry,
      );
    }));

  test("a figure is used twice", () =>
    spoil(
      (rows, entries, at) =>
        entries.map((entry) =>
          entry === rows[at]
            ? {
                ...rows[at],
                figures: { ...rows[at]!.figures, mrp: rows[at]!.figures.rate },
              }
            : entry,
        ) as Entry[],
    ));
});

describe("S20 scans", () => {
  test("S20.1 a page with hidden text behind a picture is not trusted", () => {
    expect(texts.get("scan-with-hidden-text")!.map(({ real }) => real)).toEqual(
      [false, false],
    );
  });

  test("S20.2 none of the digital pages is taken for a scan", () => {
    const pages = sixty.flatMap(({ bill }) => texts.get(bill)!);
    expect(pages.length).toBeGreaterThanOrEqual(220);
    expect(pages.filter(({ real }) => !real)).toEqual([]);
  });

  test("S20.3 a PDF with both kinds is judged page by page", () => {
    expect(texts.get("digital-and-scanned")!.map(({ real }) => real)).toEqual([
      true,
      false,
      true,
    ]);
  });
});
