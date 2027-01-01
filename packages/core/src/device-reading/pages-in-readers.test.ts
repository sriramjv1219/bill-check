import { describe, expect, test } from "vitest";
import { isOtherPage } from "./complete";
import { readHeader } from "./header";
import { layOut } from "./rows";
import { pageOf, type Cells } from "./made-up-page";
import { readPdfPage } from "./read-pdf";
import { firstPage } from "./rows";

// What F4 changes in the readers, so that a problem with the pages is asked and does not make a page unread.

const headings: Cells = {
  no: "#",
  name: "Particulars",
  qty: "Qty",
  rate: "Rate",
  amount: "Amount",
};
const row = (no: number): Cells => ({
  no: String(no),
  name: `Item ${no}`,
  qty: "1",
  rate: "10.00",
  amount: "10.00",
});

describe("S58.2 rows that skip over the end of a page (F4 Q6)", () => {
  const first = readPdfPage(
    pageOf([headings, "PHARMACY", row(1), row(2)]),
    firstPage,
  );
  const second = (no: number) =>
    readPdfPage(pageOf([headings, row(no), row(no + 1)]), first.carry);

  test("many rows skipped, or numbers that go back, are a matter of pages", () => {
    expect(second(8).why).toBeNull();
    expect(second(2).why).toBeNull();
    expect(isOtherPage(2, 8)).toBe(true);
  });

  test("one or two rows skipped still make the page unread", () => {
    expect(second(4).why).toBe("incomplete_text");
    expect(isOtherPage(2, 7)).toBe(false);
  });

  test("S59.4 a row under no heading of its page is marked", () => {
    expect(second(3).page.rows[0]).toMatchObject({
      section: "PHARMACY",
      carried: true,
    });
    expect(first.page.rows[0]!.carried).toBeUndefined();
  });
});

describe("S56 the bill number at the top of a page", () => {
  const numberOn = (...lines: string[]) =>
    readHeader(layOut(pageOf([...lines, headings, row(1)]), firstPage))
      .billNumber;

  test("S56.1 'BillNo', as a photo reader can join it", () => {
    expect(numberOn("BillNo: IP-2201")).toBe("IP-2201");
    expect(numberOn("Bill No: IP-2201")).toBe("IP-2201");
  });

  test("S56.4 an interim and a final number on one page say neither", () => {
    expect(numberOn("Interim Bill No: IP-1", "Final Bill No: IP-9")).toBeNull();
    expect(numberOn("Bill No: IP-1", "Bill No: IP-1")).toBe("IP-1");
  });
});
