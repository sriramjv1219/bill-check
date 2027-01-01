import {
  firstPage,
  newBill,
  newPage,
  readPdfPage,
  readPhotoPage,
  toBill,
  toBreakdown,
  type Bill,
  type Carry,
  type Category,
  type PageRecord,
} from "@bill-check/core";
import { items } from "@bill-check/core/items";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { beforeAll, describe, expect, test } from "vitest";
import { answers, billBytes, type Answers } from "@/lib/test-tools/bills";
import { loadReadings } from "@/lib/test-tools/readings";
import { readPdfText } from "./pdf-text";

// S30 to S33 on all made-up bills: what a family sees of the whole bill, against the answer keys.

type Known = { key: Answers; pages: PageRecord[]; bill: Bill };
const known = new Map<string, Known>();
const saved = new Map([
  ...loadReadings().pages,
  ...loadReadings("photos").pages,
]);
const ok = { ok: true, why: null };

async function pagesOf(key: Answers): Promise<PageRecord[]> {
  const pages: PageRecord[] = [];
  let carry: Carry = firstPage;
  const photo = (at: number, file: string, page = 1) => {
    const seen = saved.get(file)!;
    const reading = readPhotoPage(seen, seen.ink, carry);
    ({ carry } = reading);
    const results = {
      O1: { ok: !reading.missingRows && !reading.why, why: reading.why },
    };
    pages.push({
      ...newPage(at, page, "photo"),
      photo: reading,
      results: results as PageRecord["results"],
    });
  };
  if (key.kind !== "pdf") {
    key.files.forEach((file, i) => photo(i + 1, file));
    return pages;
  }
  const task = pdfjs.getDocument({
    data: billBytes(key.files[0]!),
    password: "made-up-1234",
    verbosity: 0,
  });
  const pdf = await task.promise;
  for (let n = 1; n <= pdf.numPages; n++) {
    const text = await readPdfText(await pdf.getPage(n), pdfjs.OPS);
    const reading = readPdfPage(text, carry);
    ({ carry } = reading);
    pages.push({
      ...newPage(1, n, "pdf"),
      pdf: reading,
      results: { P1: ok },
    });
  }
  await task.destroy();
  return pages;
}

beforeAll(async () => {
  for (const key of [
    ...answers("60"),
    ...answers("more"),
    ...answers("photos"),
  ]) {
    const pages = await pagesOf(key);
    const bill = toBill(newBill("test"), pages, items);
    known.set(key.bill, { key, pages, bill });
  }
}, 300_000);

/** The scans are read as photos in the app. Their text here is not what a family gets. */
const isScan = ({ bill }: Answers) =>
  bill === "scan-with-hidden-text" || bill === "digital-and-scanned";
const all = () => [...known.values()].filter(({ key }) => !isScan(key));
const sixty = () => all().filter(({ key }) => key.bill.startsWith("bill-"));
const kind = (...kinds: string[]) =>
  sixty().filter(({ key }) => kinds.includes(key.kind));
const linesOf = ({ pages }: Bill) => pages.flatMap(({ lines }) => lines);

/** The category of each item on the made-up bills, written out by hand. */
const groups: Partial<Record<Category, string>> = {
  room: "Private Ward Bed",
  icu: "ICU Bed",
  nursing: "Nursing Charge per day",
  diet: "Diet Charge per day",
  doctor_visits:
    "Consultant Visit - Dr Test One, Consultant Visit - Dr Test Two",
  physiotherapy: "Physiotherapy Session",
  procedures: "ECG",
  imaging: "Chest X-ray, Ultrasound Abdomen",
  laboratory:
    "Blood Sugar Random, CRP, Complete Blood Count, Liver Function Test, Serum Creatinine, Serum Electrolytes, Thyroid Profile, Urine Routine",
  medicines:
    "Amoxiclav 1.2g Inj, Ceftriaxone 1g Inj, Dexamethasone 4mg Inj, Enoxaparin 40mg Inj, Metronidazole 100ml Inf, Normal Saline 500ml, Ondansetron 4mg Inj, Pantoprazole 40mg Inj, Paracetamol 650mg Tab, Potassium Chloride Inj, Ringer Lactate 500ml, Tramadol 50mg Inj",
  consumables:
    "ECG Electrode, Gauze Swab Pack, IV Cannula 20G, IV Infusion Set, Micropore Tape 1in, Surgical Gloves 7.5, Syringe 10ml, Syringe 5ml, Three-way Stopcock, Urine Bag",
  admin_other:
    "Hospital Service Charge, Miscellaneous Charges, Other Charges, Sundry Items",
};
const groupOf = new Map(
  Object.entries(groups).flatMap(([category, names]) =>
    names.split(", ").map((name) => [name, category] as const),
  ),
);

const unreadOf = ({ pages }: Bill) => pages.flatMap(({ unread }) => unread);
const sumOf = (amounts: number[]) => amounts.reduce((a, b) => a + b, 0);

describe("S30 the hospital, the stay and the total", () => {
  test("S30.1 are right on all 30 PDF bills", () => {
    expect(kind("pdf")).toHaveLength(30);
    for (const { key, bill } of kind("pdf")) {
      const { hospital, admitted, discharged, nights } = key.header;
      expect(bill, key.bill).toMatchObject({
        hospital: { value: hospital, clear: true },
        admitted: { value: admitted, clear: true },
        discharged: { value: discharged, clear: true },
        nights,
        total: { value: key.totals.gross, clear: true },
      });
    }
  });

  test("S30.1 and on the 30 photo bills. What is not read is left empty", () => {
    for (const { key, bill } of kind("good-photo", "poor-photo")) {
      const { hospital, admitted, discharged, nights } = key.header;
      expect(
        [
          bill.hospital?.value,
          bill.admitted?.value,
          bill.discharged?.value,
          bill.nights,
          bill.total?.value,
        ],
        key.bill,
      ).toEqual([hospital, admitted, discharged, nights, key.totals.gross]);
    }
    // Printed in letters of dots, so neither reader got a name.
    expect(known.get("dot-matrix-photo")!.bill.hospital).toBeNull();
    // This bill prints no totals.
    expect(known.get("sideways-photo")!.bill.total).toBeNull();
  });

  test("S30.4 nothing of the patient is in the bill", () => {
    for (const { key, bill } of all())
      expect(JSON.stringify(bill), key.bill).not.toMatch(
        /test patient|uhid|gallbladder|removal/i,
      );
  });
});

describe("S31 every line", () => {
  test("S31.1 every line of the answer key is shown on its page, with its figures", () => {
    for (const { key, bill } of all()) {
      const noRate = key.bill.startsWith("no-rate");
      const lines = linesOf(bill);
      expect(lines.length, key.bill).toBe(key.lines.length);
      for (const [i, line] of lines.entries()) {
        const { page, qty, rate, amount } = key.lines[i]!;
        const wanted = {
          page,
          qty: qty * 1000,
          rate: noRate ? null : rate,
          amount,
        };
        const got = {
          page: line.page,
          qty: line.qtyMilli,
          rate: line.ratePaise,
          amount: line.amountPaise,
        };
        // S31.2: a figure that is not as printed is always marked, also if nobody could read it.
        for (const name of ["qty", "rate", "amount"] as const)
          if (line.notClear.includes(name)) got[name] = wanted[name] as number;
        expect(got, `${key.bill} line ${i + 1}`).toEqual(wanted);
      }
    }
  });

  test("S31.1 a row number is as it is printed, or left out", () => {
    let missing = 0;
    let all = 0;
    for (const { key, bill } of sixty())
      for (const [i, { serial }] of linesOf(bill).entries()) {
        const { no } = key.lines[i]!;
        all++;
        if (serial === null) missing++;
        else expect(serial, `${key.bill} row ${no}`).toBe(no);
      }
    expect(missing).toBeLessThan(all / 1000);
  });

  test("S31.1 the names are as they are printed, but for spaces and marks", () => {
    const letters = (text: string) => text.replace(/[^a-z0-9.]/gi, "");
    const share = (bills: Known[]) => {
      const right = bills.flatMap(({ key, bill }) =>
        linesOf(bill).map(
          ({ text }, i) => letters(text) === letters(key.lines[i]!.item),
        ),
      );
      return (100 * right.filter(Boolean).length) / right.length;
    };
    expect(share(kind("pdf"))).toBeGreaterThan(98.5);
    // On a photo, both readers often take the 1 of "1in" for an l. It is shown as they read it.
    expect(share(kind("good-photo"))).toBeGreaterThan(90);
    expect(share(kind("poor-photo"))).toBeGreaterThan(85);
  });

  test("S31.3 lines in Hindi are listed as not read, in their place, and nothing else is", () => {
    for (const { key, bill } of all())
      expect(unreadOf(bill), key.bill).toEqual(
        (key.unread ?? []).map(({ after }) => ({ after, reason: "language" })),
      );
    expect(unreadOf(known.get("hindi-rows")!.bill)).toHaveLength(2);
    expect(unreadOf(known.get("hindi-rows-photo")!.bill)).toHaveLength(2);
  });
});

test("S32.1 every line of the 60 bills is in the group of its item", () => {
  expect(sixty()).toHaveLength(60);
  for (const { key, bill } of sixty())
    for (const [i, { category, text }] of linesOf(bill).entries()) {
      const { item } = key.lines[i]!;
      expect(category, `${key.bill} ${item}, read as ${text}`).toBe(
        groupOf.get(item),
      );
    }
});

describe("S33 where the money went", () => {
  test("S33.2 the groups and what is not itemised are the total, to the paisa", () => {
    for (const { key, bill } of all()) {
      const { groups, linesPaise, gapPaise, total } = toBreakdown(bill);
      expect(sumOf(groups.map(({ paise }) => paise))).toBe(linesPaise);
      const printed = sumOf(key.lines.map(({ amount }) => amount));
      expect(linesPaise, key.bill).toBe(printed);
      expect(total?.value, key.bill).toBe(key.totals.gross);
      expect(gapPaise, key.bill).toBe(
        key.totals.gross === undefined ? null : key.totals.gross - printed,
      );
    }
    // The two lines in Hindi.
    const { gapPaise } = toBreakdown(known.get("hindi-rows")!.bill);
    expect(gapPaise).toBe(107_000);
  });

  test("S33.1 S33.3 the groups are in order, and what is printed below the total is as printed", () => {
    for (const { key, bill } of all()) {
      const { groups, after, total } = toBreakdown(bill);
      const amounts = groups.map(({ paise }) => paise);
      expect(amounts).toEqual(amounts.toSorted((a, b) => b - a));
      if (!total) continue;
      const { discount, net, balance, advance, advance_credited } = key.totals;
      const credited = advance_credited ?? advance;
      const wanted = { discount, net, credited, balance };
      for (const [name, value] of Object.entries(wanted))
        // A discount of 0 is not printed.
        if (value)
          expect(
            after[name as keyof typeof wanted]?.value,
            `${key.bill} ${name}`,
          ).toBe(value);
    }
  });
});
