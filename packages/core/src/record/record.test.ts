import { describe, expect, test } from "vitest";
import { categories } from "../categories";
import { checkIds } from "../checks/types";
import { pageOf, type Cells } from "../device-reading/made-up-page";
import { readPdfPage } from "../device-reading/read-pdf";
import { firstPage } from "../device-reading/rows";
import { items } from "../items";
import { photoOfPage, type MadeUpPage } from "../photo/made-up-photo";
import { judge } from "../photo/judge";
import { newBill, newPage, type BillRecord, type PageRecord } from "../reading";
import catalogue from "../data/catalogue.json" with { type: "json" };
import cityList from "../data/cities.json" with { type: "json" };
import {
  cityOf,
  codeFrom,
  namesAPerson,
  inGroups,
  isReaderVersion,
  tidyHospital,
  toCode,
  toRecord,
  type Feedback,
  type SavedRecord,
} from ".";

// Every name, number and date here is made up. They stand for what must never be kept.

const identifiers = {
  name: "Meenakshi Sundaram",
  uhid: "UHID48213377",
  billNumber: "IPB/26-27/009341",
  phone: "9840012345",
  address: "14 Temple Tank Street, Mylapore",
  policy: "POL-7781-2290-114",
  admitted: "02-03-2026",
  discharged: "07-03-2026",
  reason: "Dengue fever with low platelets",
  doctor: "Dr Harish Narayan",
};

const heading: Cells = {
  no: "No",
  date: "Date",
  name: "Particulars",
  qty: "Qty",
  rate: "Rate",
  amount: "Amount",
};
const charge = (
  no: string,
  name: string,
  qty: string,
  rate: string,
  amount: string,
): Cells => ({
  no,
  date: "03-03-2026",
  name,
  qty,
  rate,
  amount,
});

function pdfPage(lines: (Cells | string)[]): PageRecord {
  return {
    ...newPage(1, 1, "pdf"),
    results: { P1: { ok: true, why: null } },
    pdf: readPdfPage(pageOf(lines), firstPage),
  };
}

/** A bill with the same charge twice, so that there is a point, and identifiers all over it. */
const full = () =>
  pdfPage([
    "LANTERN HILL HOSPITAL",
    `Patient Name: ${identifiers.name}   UHID: ${identifiers.uhid}`,
    `Bill No: ${identifiers.billNumber}   Phone: ${identifiers.phone}`,
    `Address: ${identifiers.address}`,
    `Policy No: ${identifiers.policy}   Consultant: ${identifiers.doctor}`,
    `Admission Date: ${identifiers.admitted}`,
    `Discharge Date: ${identifiers.discharged}`,
    `Diagnosis: ${identifiers.reason}`,
    heading,
    charge(
      "1",
      `Private Room for ${identifiers.name}`,
      "1",
      "5000.00",
      "5000.00",
    ),
    charge("2", "Complete Blood Count", "1", "400.00", "400.00"),
    charge("3", "Complete Blood Count", "1", "400.00", "400.00"),
    charge(
      "4",
      `Other ${identifiers.uhid} ${identifiers.phone}`,
      "1",
      "100.00",
      "100.00",
    ),
    { name: "Gross Total", amount: "5900.00" },
  ]);

const codeHash = "ab".repeat(32);

const record = (
  pages: PageRecord[],
  bill: BillRecord = newBill("r"),
  feedback: Feedback = {},
  pdfFiles = [1],
) => toRecord({ bill, pages, items, feedback, codeHash, pdfFiles })!;

/** Every text anywhere in the record. */
const texts = (value: unknown): string[] =>
  typeof value === "string"
    ? [value]
    : value && typeof value === "object"
      ? Object.values(value).flatMap(texts)
      : [];

const recordKeys = [
  "code_hash",
  "consent_version",
  "rules_version",
  "reader_version",
  "source",
  "hospital",
  "city",
  "bill_month",
  "nights",
  "pages",
  "pages_unread",
  "gross_paise",
  "usefulness",
  "nps",
  "next_step",
  "lines",
  "findings",
];
const lineKeys = [
  "line_no",
  "category",
  "item_id",
  "qty_milli",
  "rate_paise",
  "amount_paise",
  "corrected",
];
const findingKeys = [
  "finding_no",
  "check_id",
  "class",
  "line_nos",
  "will_ask",
  "at_stake_paise",
  "rating",
];

function hasOnlyListedFields(made: SavedRecord) {
  expect(Object.keys(made)).toEqual(recordKeys);
  for (const line of made.lines) expect(Object.keys(line)).toEqual(lineKeys);
  for (const one of made.findings)
    expect(Object.keys(one)).toEqual(findingKeys);
}

describe("S79 what a record holds", () => {
  test("S79.1 only the listed fields, whatever else a bill carries", () => {
    const page = {
      ...full(),
      patient: identifiers.name,
    } as PageRecord;
    const bill = {
      ...newBill("r"),
      uhid: identifiers.uhid,
      letters: { query: { text: identifiers.reason, basis: "b" } },
    } as BillRecord;
    const made = record([page], bill);
    hasOnlyListedFields(made);
    expect(JSON.stringify(made)).not.toContain(identifiers.reason);
  });

  test("S79.2 S79.6 S79.7 no name, number, address, exact date, reason or printed row", () => {
    const made = record([full()]);
    const all = JSON.stringify(made).toLowerCase();
    for (const value of Object.values(identifiers))
      for (const part of value.split(/[\s,]+/).filter((one) => one.length > 3))
        expect(all).not.toContain(part.toLowerCase());
    expect(all).not.toMatch(
      /complete blood|private room|particulars|2026-03-0[2-9]|0[2-7]-03-2026/,
    );
    // Every text in it is a hash, a version, a word of a fixed list, or the hospital.
    const allowed = new Set<string>([
      made.code_hash,
      made.consent_version,
      made.rules_version,
      made.reader_version,
      made.source,
      made.hospital!,
      made.bill_month!,
      ...categories,
      ...checkIds,
      ...catalogue.items.map(({ id }) => id),
      "likely_error",
      "worth_asking",
    ]);
    expect(texts(made).filter((one) => !allowed.has(one))).toEqual([]);
    expect(made).toMatchObject({
      hospital: "lantern hill hospital",
      bill_month: "2026-03-01",
      nights: 5,
      gross_paise: 590000,
      lines: expect.any(Array),
    });
    // The fourth row names a UHID, so it is left out, whatever its amount is.
    expect(made.lines).toHaveLength(3);
    expect(made.findings.length).toBeGreaterThan(0);
    expect(made.findings[0]!.line_nos).toEqual([2, 3]);
  });

  test("S79.3 which rules and readers, the source and the unread pages", () => {
    const unread: PageRecord = { ...newPage(2, 1, "photo"), leftOut: "family" };
    const made = record([full(), unread], newBill("r"), {}, [1]);
    expect(made).toMatchObject({ source: "mixed", pages: 2, pages_unread: 1 });
    expect(made.rules_version).toMatch(/^\d+$/);
    expect(made.reader_version).toMatch(
      /^pdfjs-[\d.]+\|none\|none\|read-\d+\|none\|none\|device_first$/,
    );
    expect(isReaderVersion(made.reader_version)).toBe(true);
    const byAi = record([full()], {
      ...newBill("r"),
      aiTags: { first: "a", second: "Not A Tag!" },
    });
    expect(byAi.reader_version.split("|").slice(4, 6)).toEqual(["a", "none"]);
  });

  test("S79.4 on a photo, a quantity that the readers differ on is saved empty", () => {
    const page: MadeUpPage = {
      rows: [
        {
          name: "Dressing pack",
          qty: 2,
          rate: 50,
          amount: 100,
          tesseract: { qty: 7 },
        },
        { name: "Syringe", qty: 3, rate: 10, amount: 30 },
        { name: "Gauze roll", qty: 1, rate: 40, amount: null },
        { name: "Cotton", qty: 1, rate: 20, amount: 20 },
      ],
    };
    const made = record(
      [
        {
          ...newPage(1, 1, "photo"),
          results: { O1: { ok: true, why: null } },
          photo: photoOfPage(page),
        },
      ],
      newBill("r"),
      {},
      [],
    );
    expect(made.source).toBe("photo");
    const [dressing, syringe] = made.lines;
    expect(dressing).toMatchObject({
      line_no: 1,
      qty_milli: null,
      amount_paise: 10000,
    });
    expect(syringe).toMatchObject({
      line_no: 2,
      qty_milli: 3000,
      rate_paise: 1000,
      amount_paise: 3000,
    });
    // A line with no amount is not saved, and the others keep their numbers.
    expect(made.lines.map(({ line_no }) => line_no)).toEqual([1, 2, 4]);
  });

  test("S79.5 a hospital that the family typed is never kept", () => {
    const bill = {
      ...newBill("r"),
      corrected: { hospital: identifiers.name + " Hospital" },
    };
    expect(record([full()], bill).hospital).toBeNull();
  });

  test("S79.5 only what reads as a hospital's name", () => {
    expect(
      tidyHospital("SRI KUMARAN HOSPITALS (P) LTD., 12 Anna Salai 600002"),
    ).toBe("sri kumaran hospitals");
    expect(tidyHospital("Blue Lotus Nursing Home - Phone 9840012345")).toBe(
      "blue lotus nursing home",
    );
    for (const bad of [
      identifiers.name,
      "Patient Name: Ravi Hospital",
      "City Hospital UHID48213377",
      "accounts@cityhospital.in",
      "Baby of Lakshmi Memorial Hospital",
      "a very long name that goes on and on and on and on and on and on hospital",
      null,
    ])
      expect(tidyHospital(bad)).toBeNull();
  });

  test("S79.5 a city only from our list", () => {
    expect(cityOf("BANGALORE")).toBe("Bengaluru");
    expect(cityOf("Navi Mumbai")).toBe("Navi Mumbai");
    expect(cityOf(identifiers.address)).toBeNull();
    expect(cityOf("Chennai 600004 Mylapore")).toBeNull();
    const names = cityList.cities.flat();
    expect(new Set(names.map((one) => one.toLowerCase())).size).toBe(
      names.length,
    );
  });

  test("S76.1 the answers, and the marks of the points", () => {
    const pages = [full()];
    const key = judge(newBill("r"), pages, items)!.findings[0]!;
    const mark = key.lineIds.length
      ? `${key.checkId}@${key.lineIds.join()}`
      : key.key;
    const made = record(
      pages,
      { ...newBill("r"), marks: { [mark]: "ask" } },
      {
        ratings: { [mark]: "wrong" },
        usefulness: 4,
        recommend: 0,
        plan: "letter",
      },
    );
    expect(made).toMatchObject({
      usefulness: 4,
      nps: 0,
      next_step: "ask_hospital",
    });
    expect(made.findings[0]).toMatchObject({ will_ask: true, rating: "wrong" });
    const silent = record(pages);
    expect(silent).toMatchObject({
      usefulness: null,
      nps: null,
      next_step: null,
    });
    expect(silent.findings[0]).toMatchObject({ will_ask: null, rating: null });
  });

  test("S79.1 no record of a bill that cannot be checked", () => {
    const old = { ...full(), forChecks: undefined };
    expect(
      toRecord({
        bill: newBill("r"),
        pages: [old],
        items,
        feedback: {},
        codeHash,
        pdfFiles: [1],
      }),
    ).toBeNull();
    expect(
      toRecord({
        bill: newBill("r"),
        pages: [],
        items,
        feedback: {},
        codeHash,
        pdfFiles: [],
      }),
    ).toBeNull();
  });
});

describe("the review of stage 2", () => {
  test("S79.2 S79.5 no person, doctor, reason, date or number rides on a hospital's name", () => {
    for (const bad of [
      "Meenakshi Sundaram Medical ICU",
      "Meenakshi Sundaram Medical",
      "Consultant: Dr Harish Narayan Medical Oncology",
      "Smt Meenakshi Sundaram Medical College Ward",
      "Meenakshi Sundaram (45 Yrs Female) Medical Ward",
      "Dengue Fever Medical Management",
      "Lantern Hospital DOA 02/03/26 DOD 07/03/26",
      "Lantern Hospital Ph 98 40 01 23 45",
      "Lantern Hospital UH ID AB 12 34 56",
      "Lantern Hospital Consultant Dr Harish",
    ])
      expect(tidyHospital(bad), bad).toBeNull();
    for (const good of [
      "Lantern Medical Centre",
      "Lantern Institute of Medical Sciences",
      "Sri Lantern Health Care",
      "Dr. Lantern Eye Hospital",
    ])
      expect(tidyHospital(good), good).not.toBeNull();
  });

  test("S79.2 a number that names a person, read as a charge, is not saved", () => {
    const row = (name: string, amount: string): Cells => ({ name, amount });
    const page = pdfPage([
      "LANTERN HILL HOSPITAL",
      heading,
      charge("1", "Complete Blood Count", "1", "400.00", "400.00"),
      row("UHID", "48213377"),
      row("Patient Mobile", "9840012345"),
      row("Patient Mobile", "9840012345"),
      row("Policy No", "7781229"),
      { name: "Gross Total", amount: "400.00" },
    ]);
    const made = record([page]);
    expect(JSON.stringify(made)).not.toMatch(/48213377|9840012345|7781229/);
    expect(made.lines).toMatchObject([{ line_no: 1, amount_paise: 40000 }]);
  });

  test("S79.6 a bill date that the readers differ on gives no month", () => {
    const page: PageRecord = {
      ...newPage(1, 1, "photo"),
      results: { O1: { ok: true, why: null } },
      photo: photoOfPage({
        rows: [{ name: "Syringe", qty: 3, rate: 10, amount: 30 }],
      }),
    };
    page.photo!.headers = page.photo!.headers.map((one, i) => ({
      ...one,
      page: {
        ...one.page,
        header: {
          hospital: null,
          city: null,
          admitted: null,
          discharged: "2026-03-07",
          billDate: i ? "2026-03-07" : "2026-08-07",
          billType: "final",
        },
      },
    }));
    expect(record([page], newBill("r"), {}, []).bill_month).toBe("2026-03-01");
  });

  test("S79.3 a page read only in part, or not yet, is not a read page", () => {
    const partly: PageRecord = {
      ...newPage(2, 1, "photo"),
      results: { O1: { ok: true, why: null }, O3: { ok: false, why: null } },
      photo: photoOfPage({
        rows: [{ name: "Syringe", qty: 3, rate: 10, amount: 30 }],
        gaps: [1],
      }),
    };
    const waiting: PageRecord = { ...newPage(3, 1, "photo"), added: true };
    expect(record([full(), partly, waiting]).pages_unread).toBe(2);
  });

  test("S80.1 a quantity too large for the database is saved empty", () => {
    const page = pdfPage([
      "LANTERN HILL HOSPITAL",
      heading,
      charge("1", "Syringe", "25,00,000", "1.00", "25,00,000.00"),
      { name: "Gross Total", amount: "25,00,000.00" },
    ]);
    expect(record([page]).lines[0]!.qty_milli).toBeNull();
  });
});

describe("the review of stage 3", () => {
  test("S79.2 every way that a number of a person is labelled", () => {
    for (const label of [
      "U.H.I.D. No",
      "UHID",
      "I.P. No.",
      "M.R. No.",
      "Reg. No. 48213377",
      "Ph. No.",
      "Mob No",
      "MRD No",
      "IP Number",
      "Admission No",
      "Patient Mobile",
      "Mobile : 9840012345",
      "Patient ID",
      "Claim No",
      "Policy No",
      "A/c No",
    ])
      expect(namesAPerson(label), label).toBe(true);
  });

  test("S79.8 an ordinary charge is not taken for one", () => {
    for (const charge of [
      "Mobile X-Ray",
      "TPA Processing Charges",
      "Patient ID Band",
      "Registration Charges",
      "Admission Charges",
      "Claim Processing Fee",
      "Member Surgeon Fee",
      "Bed Pan",
      "Contact Lens",
      "PH Test",
      "I.P. Consultation",
    ])
      expect(namesAPerson(charge), charge).toBe(false);
  });

  test("S79.5 a hospital named after Shri is kept, and a patient marked Pt is not", () => {
    expect(tidyHospital("Shri Lantern Hospital")).toBe("shri lantern hospital");
    expect(tidyHospital("Pt Sunita Lantern Hospital")).toBeNull();
  });
});

describe("the review of stage 4", () => {
  test("S79.2 more ways that a number of a person is printed", () => {
    for (const label of [
      "IPNO: 48213",
      "OPNO 48213",
      "IPDNO 5521",
      "Mobile: +91 98400 12345",
      "Claim: HDF48213377",
      "Policy: P/1234/5678",
      "Account: XX481233",
      "MR 482133",
    ])
      expect(namesAPerson(label), label).toBe(true);
  });

  test("S79.8 medicines marked IP or MR are ordinary charges", () => {
    for (const medicine of [
      "Sodium Chloride Inj IP 500ml",
      "Paracetamol Tab IP 500 mg",
      "Ringer Lactate IP 500 ml",
      "Aceclofenac MR 200",
      "Metformin MR 1000",
    ])
      expect(namesAPerson(medicine), medicine).toBe(false);
  });

  test("S79.5 a name after the name of the hospital is not kept", () => {
    expect(tidyHospital("Lantern Hospital Shri Ramesh Kumar")).toBeNull();
    expect(tidyHospital("Shri Lantern Hospital")).toBe("shri lantern hospital");
  });
});

describe("the last review", () => {
  test("S79.2 numbers of a patient at the start of a row, and other ways to label one", () => {
    for (const label of [
      "IP 4821",
      "OP 2345",
      "MR 1234",
      "IP/2026/004821",
      "IP: 2026/004821",
      "IP-4821 Room Rent",
      "IP-24-000123",
      "OP/24/00012",
      "MR24-1234",
      "Patient ID: A1234",
      "Regn No 5567",
      "UHIDNO 12345",
    ])
      expect(namesAPerson(label), label).toBe(true);
    expect(namesAPerson("OP 2D Echo")).toBe(false);
  });

  test("S79.5 a later Shri or Sri, also where the name begins with one", () => {
    expect(tidyHospital("Shri Lantern Hospital Shri Ramesh Kumar")).toBeNull();
    expect(tidyHospital("Lantern Hospital Sri Ramesh")).toBeNull();
    expect(tidyHospital("Sri Lantern Hospital")).toBe("sri lantern hospital");
  });
});

describe("the review of the whole branch", () => {
  test("S79.2 other names for a person's numbers", () => {
    for (const label of [
      "Tel No 9840012345",
      "Telephone: 044 2498 1234",
      "Cell No",
      "WhatsApp 98400 12345",
      "Helpline 1800 123 4567",
      "Emergency No",
      "UMR No",
      "UMR 482133",
      "CR No 5567",
      "Hosp No",
      "Hospital Number 4821",
      "ABHA No",
      "ABHA ID",
      "Passport No",
      "Insurance No",
    ])
      expect(namesAPerson(label), label).toBe(true);
    for (const charge of [
      "Telephone Charges",
      "Cell Count",
      "Emergency Room Charges",
      "Insurance Processing Fee",
      "Hospital Charges 500",
      "Tab Metoprolol CR 200",
    ])
      expect(namesAPerson(charge), charge).toBe(false);
  });
});

describe("a year that no store takes", () => {
  test("S79.6 a year that was misread leaves the month empty, and the record can still be saved", () => {
    const stay = { admitted: "0025-03-02", discharged: "0025-03-07" };
    const made = toRecord({
      bill: { ...newBill("r"), corrected: stay },
      pages: [
        {
          ...newPage(1, 1, "photo"),
          results: { O1: { ok: true, why: null } },
          photo: photoOfPage({
            rows: [{ name: "Syringe", qty: 3, rate: 10, amount: 30 }],
          }),
        },
      ],
      items,
      feedback: {},
      codeHash: "0".repeat(64),
      pdfFiles: [],
    })!;
    expect(made.bill_month).toBeNull();
  });
});

describe("what the review found thinly tested", () => {
  const onPhoto = (feedback: Feedback = {}) => {
    const page: PageRecord = {
      ...newPage(1, 1, "photo"),
      results: { O1: { ok: true, why: null } },
      photo: photoOfPage({
        rows: [{ name: "Syringe", qty: 3, rate: 10, amount: 30 }],
      }),
    };
    return toRecord({
      bill: newBill("r"),
      pages: [page],
      items,
      feedback,
      codeHash: "0".repeat(64),
      pdfFiles: [],
    })!;
  };

  /** A page as AI read it, with this city at its top. Only such a page gives a city (F7 Q3). */
  const readByAi = (city: string) =>
    toRecord({
      bill: newBill("r"),
      pages: [
        {
          ...newPage(1, 1, "photo"),
          results: { O3: { ok: true, why: null } },
          ai: {
            ...readPdfPage(
              pageOf([
                "LANTERN HILL HOSPITAL",
                {
                  no: "No",
                  name: "Particulars",
                  qty: "Qty",
                  rate: "Rate",
                  amount: "Amount",
                },
                {
                  no: "1",
                  name: "Syringe",
                  qty: "3",
                  rate: "10.00",
                  amount: "30.00",
                },
              ]),
              firstPage,
            ).page!,
            header: {
              hospital: null,
              city,
              admitted: null,
              discharged: null,
              billDate: null,
              billType: null,
            },
          },
        },
      ],
      items,
      feedback: {},
      codeHash: "0".repeat(64),
      pdfFiles: [],
    })!;

  test("S79.5 a city of our list reaches the record, and an address does not", () => {
    const [[city]] = cityList.cities as [string[]];
    expect(readByAi(city!).city).toBe(city);
    expect(readByAi("14 Temple Tank Street").city).toBeNull();
  });

  test("S79.9 each answer about what comes next is saved as the design says", () => {
    const saved = (
      ["desk", "letter", "itemised", "nothing", "unsure"] as const
    ).map((plan) => onPhoto({ plan }).next_step);
    expect(saved).toEqual([
      "ask_hospital",
      "ask_hospital",
      "ask_hospital",
      "nothing",
      "other",
    ]);
  });

  test("S79.8 a line holds its item, its group and its figures", () => {
    expect(onPhoto().lines).toEqual([
      {
        line_no: 1,
        category: "admin_other",
        item_id: null,
        qty_milli: 3000,
        rate_paise: 1000,
        amount_paise: 3000,
        corrected: false,
      },
    ]);
  });
});

describe("S78 the deletion code", () => {
  test("S78.1 26 letters and numbers, from 130 random bits, in groups", () => {
    const code = codeFrom(Uint8Array.from({ length: 26 }, (_, i) => i));
    expect(code).toHaveLength(26);
    expect(code).toBe("0123456789ABCDEFGHJKMNPQRS");
    expect(codeFrom(new Uint8Array(26).fill(255))).toBe("Z".repeat(26));
    expect(inGroups(code)).toBe("0123-4567-89AB-CDEF-GHJK-MNPQ-RS");
    expect(() => codeFrom(new Uint8Array(20))).toThrow();
  });

  test("S81.2 with or without dashes and spaces, in capitals or not", () => {
    const code = "0123456789ABCDEFGHJKMNPQRS";
    expect(toCode(" oi23-4567 89ab–cdef-ghjk-mnpq-rs ")).toBe(code);
    expect(toCode(code.slice(1))).toBeNull();
    expect(toCode(code.replace("A", "U"))).toBeNull();
    expect(toCode("")).toBeNull();
  });
});
