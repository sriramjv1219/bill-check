import { describe, expect, test } from "vitest";
import type { ReadPage } from "../schema";
import { shown } from "./compare";
import { totalOf } from "./labels";
import { pageOf, type Cells } from "./made-up-page";
import { readPdfPage } from "./read-pdf";
import { readPhotoPage } from "./read-photo";
import { firstPage, type Carry } from "./rows";

// S19, S22 and S31: headings, charges and totals that are easily taken for something else. They were found by reading
// the code on 29 December 2026. Everything here is invented. Each rule is also tried on a bill that was right before.

const line = (name: string, amount: string): Cells => ({ name, amount });
const row = (name: string, amount: string): Cells => ({
  date: "07-10-26",
  name,
  amount,
});
const plain: Cells = { name: "Description", amount: "Amount" };
const dated: Cells = { date: "Date", ...plain };

const pdf = (lines: (Cells | string)[], carry: Carry = firstPage) =>
  readPdfPage(pageOf(lines), carry);
const photo = (lines: (Cells | string)[], carry: Carry = firstPage) =>
  readPhotoPage(
    { paddle: pageOf(lines), tesseract: pageOf(lines) },
    null,
    carry,
  );
const charges = ({ rows }: ReadPage) =>
  rows.map(({ text, amount }) => [text, amount]);
const seen = ({ rows }: ReturnType<typeof photo>) =>
  rows.map(({ text, numbers }) => [shown(text), shown(numbers.amount)]);

/** The names and amounts on a PDF page that is complete, which a photo of it has to give too. */
function bothRead(lines: (Cells | string)[], carry?: Carry) {
  const { why, page } = pdf(lines, carry);
  expect(why).toBeNull();
  const inPhoto = photo(lines, carry);
  expect(inPhoto.why).toBeNull();
  expect(inPhoto.missingRows).toBe(false);
  expect(seen(inPhoto)).toEqual(
    page.rows.map(({ text, amount }) => [
      text,
      Math.round(Number(amount!.replaceAll(",", "")) * 100),
    ]),
  );
  return charges(page);
}

describe("S22.1 the heading of a column of money", () => {
  const items = [
    ["Bed", "2,000.00", "100.00", "1,900.00"],
    ["Drip Set", "1,000.00", "50.00", "950.00"],
    ["Mask", "300.00", "15.00", "285.00"],
  ] as const;
  const names = items.map(([name]) => name);

  test.each(["Tax Amount", "GST Amount", "GST Amt", "Service Tax"])(
    "%s behind the amount is not what the line costs",
    (tax) => {
      // The tax stands furthest to the right.
      const lines = [
        { ...dated, mrp: "Amount", amount: tax },
        ...items.map(([name, amount, less]) => ({
          ...row(name, less),
          mrp: amount,
        })),
      ];
      const { why, page } = pdf(lines);
      expect(why).toBeNull();
      expect(charges(page)).toEqual(items.map(([name, a]) => [name, a]));
      expect(page.rows.map((one) => one.tax)).toEqual(
        items.map(([, , tax]) => tax),
      );
      expect(seen(photo(lines)).map(([, paise]) => paise)).toEqual([
        200000, 100000, 30000,
      ]);
    },
  );

  test.each(["Discount Amount", "Disc Amount", "Disc Amt", "Discount Amt"])(
    "%s in front of the net amount is a discount",
    (heading) => {
      const { why, page } = pdf([
        { ...dated, qty: "Amount", rate: heading, amount: "Net Amount" },
        ...items.map(([name, all, less, net]) => ({
          ...row(name, net),
          qty: all,
          rate: less,
        })),
      ]);
      // Two columns can be the amount, so the PDF text alone is not enough. The discount is still known as one.
      expect(why).toBe("incomplete_text");
      expect(page.rows.map((one) => [one.discount, one.amount])).toEqual(
        items.map(([, , less, net]) => [less, net]),
      );
    },
  );

  test.each(["Amount", "Total Amount", "Net Amount", "Net Amt (Rs.)"])(
    "%s is still what the line costs",
    (heading) => {
      const lines = [
        { ...dated, amount: heading },
        ...items.map(([name, amount]) => row(name, amount)),
      ];
      expect(bothRead(lines).map(([name]) => name)).toEqual(names);
    },
  );
});

describe("S19.2 S22.1 a heading of two words that both stand for the names", () => {
  test.each([
    "Service Description",
    "Service Particulars",
    "Item Service",
    "Item Description",
  ])("%s, without a total on the page", (heading) => {
    const lines = [
      { ...dated, name: heading },
      row("Bed", "2,000.00"),
      row("Drip Set", "340.00"),
      row("Mask", "20.00"),
    ];
    expect(bothRead(lines)).toHaveLength(3);
  });

  test("two headings of days that stand close together stay two", () => {
    const { why, page } = pdf([
      { no: "From", date: "To", name: "Service Description", amount: "Amount" },
      { ...row("Bed", "2,000.00"), no: "" },
    ]);
    expect(why).toBeNull();
    expect(page.rows).toHaveLength(1);
  });
});

describe("S19.2 the words before a total", () => {
  test.each([
    ["Amount after discount", "net"],
    ["Net amount after discount", "net"],
    ["Total after Hospital Discount", "net"],
    ["After discount", "net"],
    ["Total less discount", "net"],
    ["Total before discount", "gross"],
    ["Bill amount without discount", "gross"],
  ])("%s is no discount", (label, name) => {
    for (const loose of [false, true])
      expect(totalOf(label, loose)?.name).toBe(name);
  });

  test("in a photo, a letter of them can be wrong", () => {
    expect(totalOf("Amount aftcr discounl", true)?.name).toBe("net");
    expect(totalOf("Total befare discount", true)?.name).toBe("gross");
  });

  test.each(["Consultation after discount", "No discount"])(
    "%s is no total at all",
    (label) => {
      for (const loose of [false, true])
        expect(totalOf(label, loose)).toBeNull();
    },
  );

  test.each(["Hospital Discount", "Less: Sponsor Discount (5%)"])(
    "%s is still one discount of several",
    (label) => {
      expect(totalOf(label, false)).toMatchObject({ name: "discount" });
      expect(totalOf(label, false)?.part).toBeTruthy();
    },
  );

  test("the amount after a discount is what is to be paid, unless the bill says it itself", () => {
    const lines = [
      dated,
      row("Bed", "3,000.00"),
      row("Mask", "300.00"),
      line("Gross Amount", "3,300.00"),
      line("Hospital Discount", "300.00"),
      line("Amount after discount", "3,000.00"),
    ];
    const totals = {
      gross: "3,300.00",
      discount: "300.00",
      net: "3,000.00",
    };
    expect(pdf(lines).page.totals).toEqual(totals);
    const more = [
      ...lines,
      line("Tax", "150.00"),
      line("Net payable", "3,150.00"),
    ];
    expect(pdf(more).page.totals).toEqual({
      ...totals,
      tax: "150.00",
      net: "3,150.00",
    });
  });

  test.each([
    "Overall Discount",
    "Final Discount",
    "Bill Discount",
    // Not in our list. It is known by its sum.
    "Combined Discount",
  ])("%s is not added to its own parts", (label) => {
    const { page } = pdf([
      dated,
      row("Bed", "3,300.00"),
      line("Hospital Discount", "300.00"),
      line("Pharmacy Discount", "200.00"),
      line(label, "500.00"),
    ]);
    expect(Number(page.totals.discount)).toBe(500);
  });

  test("three discounts of which none is the sum are added up", () => {
    const { page } = pdf([
      dated,
      row("Bed", "3,300.00"),
      line("Hospital Discount", "300.00"),
      line("Pharmacy Discount", "200.00"),
      line("Staff Discount", "100.00"),
    ]);
    expect(page.totals.discount).toBe("600.00");
  });
});

describe("S19.2 S22.1 a charge that is named like a section", () => {
  const mixed = [
    line("Private Ward Bed", "2,000.00"),
    line("Nursing Charges", "1,000.00"),
    line("Drip Set", "300.00"),
    line("Pharmacy", "450.00"),
    line("Mask", "20.00"),
  ];

  test("is a charge on a bill that prints only names and amounts", () => {
    expect(bothRead([plain, ...mixed, line("Total", "3,770.00")])).toEqual(
      mixed.map(({ name, amount }) => [name, amount]),
    );
    // The total can stand on the next page.
    expect(bothRead([plain, ...mixed])).toHaveLength(5);
  });

  test("is a charge among rows with dates if the total of the bill needs it", () => {
    const lines = (total: string) => [
      dated,
      row("Bed", "2,000.00"),
      line("Nursing Charges", "1,000.00"),
      row("Mask", "20.00"),
      line("Total", total),
    ];
    expect(bothRead(lines("3,020.00"))).toHaveLength(3);
    // Without it, nobody knows. It may be what the lines of a section add up to.
    expect(charges(pdf(lines("2,020.00")).page)).toHaveLength(2);
  });

  test("S18.6 a page that lists only sections stays a summary", () => {
    const sections = [
      line("Room Charges", "2,000.00"),
      line("Nursing Charges", "1,000.00"),
      line("Pharmacy", "450.00"),
    ];
    const { page } = pdf([plain, ...sections, line("Total", "3,450.00")]);
    expect(page.rows).toEqual([]);
    expect(page.subtotals).toHaveLength(3);
    // A name that we do not know, or the word for it, changes nothing.
    const more = [...sections, line("Robotics", "50.00")];
    expect(pdf([plain, ...more]).page.subtotals).toHaveLength(3);
    expect(pdf(["BILL SUMMARY", plain, ...mixed]).page.subtotals).toHaveLength(
      2,
    );
  });

  test("a section that was printed above its rows is not charged again", () => {
    const { page } = pdf([
      plain,
      "PHARMACY",
      line("Drip Set", "300.00"),
      line("Mask", "150.00"),
      line("Gauze", "20.00"),
      line("Pharmacy", "470.00"),
    ]);
    expect(page.rows).toHaveLength(3);
    expect(page.subtotals).toEqual([{ section: "Pharmacy", amount: "470.00" }]);
  });

  test("nor is one in a summary behind pages with more columns", () => {
    const first = pdf([
      { ...dated, qty: "Qty", rate: "Rate" },
      { ...row("Bed", "2,000.00"), qty: "2", rate: "1,000.00" },
    ]);
    expect(pdf([plain, ...mixed], first.carry).page.subtotals).toHaveLength(2);
  });
});

describe("S19.2 S22.1 a charge without a date above rows that add up to it", () => {
  const fee = line("Registration Fee", "3,000.00");
  const rows = [row("Bed", "2,000.00"), row("Drip Set", "1,000.00")];

  test("stays a charge if more rows follow", () => {
    const lines = [dated, fee, ...rows, row("Mask", "300.00")];
    expect(bothRead([...lines, line("Total", "6,300.00")])).toHaveLength(4);
    expect(bothRead(lines)).toHaveLength(4);
  });

  test("stays a charge if the total of the bill needs it", () => {
    const lines = [dated, fee, ...rows, line("Total", "6,000.00")];
    expect(bothRead(lines)).toHaveLength(3);
  });

  test("stays one on the page after a group that is used up", () => {
    const first = pdf([
      dated,
      line("Pharmacy Items", "300.00"),
      row("Mask", "100.00"),
      row("Gauze", "200.00"),
      line("Blood Tests", "2,300.00"),
      row("Serum Test", "2,000.00"),
      row("Blood Count", "300.00"),
    ]);
    expect(first.page.subtotals).toHaveLength(2);
    expect(first.carry.group?.leftPaise).toBe(0);
    const visit = line("Registration Fee", "2,000.00");
    expect(bothRead([dated, visit, ...rows], first.carry)).toHaveLength(3);
    expect(
      bothRead(
        [dated, visit, rows[0]!, line("Total", "6,600.00")],
        first.carry,
      ),
    ).toHaveLength(2);
  });

  test("a summary of the pages before is not charged again, although the total fits with one of its lines", () => {
    const first = pdf([
      dated,
      row("Private Room", "8,000.00"),
      line("Room Charges", "8,000.00"),
    ]);
    const last = [
      dated,
      row("Mask", "500.00"),
      line("Room Charges", "8,000.00"),
      line("Pharmacy", "500.00"),
      line("Total", "8,500.00"),
    ];
    expect(bothRead(last, first.carry)).toEqual([["Mask", "500.00"]]);
    // If the page before was not read, nobody knows.
    const unknown = { ...firstPage, after: 1, linesPaise: undefined };
    expect(bothRead(last, unknown)).toHaveLength(1);
  });

  test("a charge on the last page is known by the lines of all pages", () => {
    const first = pdf([dated, row("Private Room", "8,000.00")]);
    const last = [
      dated,
      row("Mask", "500.00"),
      line("Nursing Charges", "1,000.00"),
      line("Total", "9,500.00"),
    ];
    expect(bothRead(last, first.carry)).toHaveLength(2);
  });

  test("the total of a group is still none, also with a row of zero behind the last one", () => {
    const lines = [
      dated,
      line("Registration Charges", "3,000.00"),
      ...rows,
      row("Free Visit", "0.00"),
      line("Blood Tests", "500.00"),
      row("Serum Test", "300.00"),
      row("Blood Count", "200.00"),
      line("Total", "3,500.00"),
    ];
    expect(bothRead(lines)).toHaveLength(5);
  });

  test("nor is it if a photo lost the amount of the next group", () => {
    const first = [dated, line("Bed and Items", "3,000.00"), ...rows];
    const next = [
      row("Serum Test", "300.00"),
      row("Blood Count", "200.00"),
      row("Urine Test", "150.00"),
    ];
    // The point between rupees and paise was not seen.
    const page = photo([...first, line("Blood Tests", "65000"), ...next]);
    expect(seen(page)).toHaveLength(5);
    expect(page.totals.map(({ of }) => of)).toEqual(["Bed and Items"]);
    // The names of the groups stand further to the left than those of the rows, and nothing is left of the amount.
    const left = ({ name, ...rest }: Cells): Cells => ({ ...rest, no: name! });
    const other = photo([
      { ...dated, no: "Code" },
      left(line("Bed and Items", "3,000.00")),
      ...rows,
      left({ name: "Blood Tests" }),
      ...next,
    ]);
    expect(other.totals.map(({ of }) => of)).toEqual(["Bed and Items"]);
  });

  test("a long name that goes on below the last of these rows ends no group", () => {
    const lines = [
      dated,
      fee,
      ...rows,
      { name: "of plastic" },
      row("Mask", "300.00"),
    ];
    expect(bothRead(lines).map(([, amount]) => amount)).toEqual([
      "3,000.00",
      "2,000.00",
      "1,000.00",
      "300.00",
    ]);
  });
});

describe("S31.1 a photo of a bill that drops zeros and prints only amounts", () => {
  const amounts = "2000 1000 62.5 48.55 12.5 340 75.25 18.5".split(" ");
  const names = "ABCDEFGH".split("").map((letter) => `Invented Item ${letter}`);
  const paise = amounts.map((amount) => Math.round(Number(amount) * 100));

  test.each([
    ["with dates", dated, row],
    ["without dates", plain, line],
  ] as const)("%s, no line is lost", (_, headings, make) => {
    const lines = names.map((name, i) => make(name, amounts[i]!));
    for (const total of [[], [line("Total", "3557.3")]]) {
      const page = photo([headings, ...lines, ...total]);
      expect(seen(page)).toEqual(names.map((name, i) => [name, paise[i]]));
      expect(page.missingRows).toBe(false);
    }
  });

  test("an amount that lost its last digit leaves a gap, and its name goes to no other line", () => {
    const right = "2000.00 1000.00 62.50 48.50 12.5 340.00 75.20 18.50";
    const page = photo([
      plain,
      ...right.split(" ").map((amount, i) => line(names[i]!, amount)),
    ]);
    expect(seen(page).map(([name]) => name)).toEqual(
      names.filter((_, i) => i !== 4),
    );
    expect(page.missingRows).toBe(true);
    expect(page.gaps).toEqual([4]);
  });
});
