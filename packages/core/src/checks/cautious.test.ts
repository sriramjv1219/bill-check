import { describe, expect, test } from "vitest";
import { pageOf, type Cells } from "../device-reading/made-up-page";
import { readPdfPage } from "../device-reading/read-pdf";
import { firstPage } from "../device-reading/rows";
import { items } from "../items";
import { newBill, newPage } from "../reading";
import { toCheckBill } from "./input";
import { runChecks } from "./run";
import type { CheckId } from "./types";

// Where a bill can be read in two ways, a check says that it could not run. Each case is read from the text of a page.

function check(id: CheckId, ...pages: (Cells | string)[][]) {
  let carry = firstPage;
  const records = pages.map((lines, i) => {
    const pdf = readPdfPage(pageOf(lines, 4), carry);
    carry = pdf.carry;
    return {
      ...newPage(1, i + 1, "pdf"),
      results: { P1: { ok: true, why: null } },
      pdf,
    };
  });
  const { findings, notRun } = runChecks(
    toCheckBill(newBill("r"), records, items)!,
  );
  return {
    found: findings
      .filter(({ checkId }) => checkId === id)
      .map(({ atStakePaise }) => atStakePaise),
    reasons: [
      ...new Set(
        notRun
          .filter(({ checkId }) => checkId === id)
          .map(({ reason }) => reason),
      ),
    ],
  };
}

const head = {
  no: "S.No",
  name: "Particulars",
  qty: "Qty",
  rate: "Rate",
  amount: "Amount",
};
const row = (
  no: string,
  name: string,
  qty: string,
  rate: string,
  amount: string,
) => ({ no, name, qty, rate, amount });
const total = (name: string, amount: string) => ({ name, amount });

describe("CAL-06 beside the money of an insurer", () => {
  const charge = row("1", "Dressing Kit", "1", "100000.00", "100000.00");
  const receipts = [
    "Advance Receipts",
    { no: "R0001", name: "02-03-2026", amount: "20000.00" },
  ];
  const totals = (paid: string) => [
    total("Gross Total", "100000.00"),
    total("Advance Paid", paid),
  ];
  const unclear = { found: [], reasons: ["payments_unclear"] };
  const labels = [
    "Amount Received from TPA",
    "TPA Settlement",
    "Insurance Claim",
    "Insurance Policy Claim",
    "TPA Claim Settled (Claim No. CL/8812)",
    "Less: Insurance (Policy No. P/7001/A)",
    "Mediclaim",
    "PMJAY",
  ];

  test("does not run, whatever the line is called and wherever it stands", () => {
    for (const label of labels)
      for (const amount of ["50000.00", "50000"]) {
        const line = total(label, amount);
        const all = [...totals("70000.00"), ...receipts];
        const name = `${label} ${amount}`;
        expect(check("CAL-06", [head, charge, line, ...all]), name).toEqual(
          unclear,
        );
        expect(check("CAL-06", [line, head, charge, ...all]), name).toEqual(
          unclear,
        );
        expect(check("CAL-06", [head, charge], [line, ...all]), name).toEqual(
          unclear,
        );
      }
  });

  test("still finds a missing advance beside a number of the insurance", () => {
    for (const label of [
      "Insurance No",
      "Insurance Claim No",
      "TPA Approval No",
      "TPA Ref",
      "TPA Code",
    ])
      expect(
        check("CAL-06", [
          total(label, "4455667"),
          head,
          charge,
          ...totals("10000.00"),
          ...receipts,
        ]).found,
        label,
      ).toEqual([1_000_000]);
  });

  test("still finds it beside a fee for the work on a claim", () => {
    const fee = row(
      "2",
      "Insurance Processing Charges",
      "1",
      "500.00",
      "500.00",
    );
    expect(
      check("CAL-06", [head, charge, fee, ...totals("10000.00"), ...receipts])
        .found,
    ).toEqual([1_000_000]);
  });
});

test("Q4 CAL-06 raises no point where an insurer's money of any name is in the credit", () => {
  for (const [name, amount] of [
    ["Charges Payable by Insurance", "50000.00"],
    ["Star Health Settlement", "50000.00"],
    ["Aarogyasri", "50000.00"],
    ["Corporate Credit", "50000.00"],
    ["Mediclaim Policy", "50000"],
  ] as const)
    expect(
      check("CAL-06", [
        head,
        row("1", "Dressing Kit", "1", "100000.00", "100000.00"),
        total("Gross Total", "100000.00"),
        total(name, amount),
        total("Advance Paid", "70000.00"),
        "Advance Receipts",
        { no: "R0001", name: "02-03-2026", amount: "20000.00" },
      ]),
      name,
    ).toEqual({ found: [], reasons: ["payments_unclear"] });
});

describe("DAILY-EXCESS beside a newborn", () => {
  const stay = [
    { date: "Admission Date", name: "01-03-2026" },
    { date: "Discharge Date", name: "06-03-2026" },
    head,
  ];
  const nursing = (no: string, days = 5) =>
    row(no, "Nursing Charge per day", `${days}`, "800.00", `${days * 800}.00`);
  const bed = (no: string, name: string) =>
    row(no, name, "5", "5000.00", "25000.00");
  const unclear = { found: [], reasons: ["totals_unclear"] };

  test("does not run, whatever names the baby", () => {
    for (const name of [
      "Infant Warmer",
      "Nursery Charges",
      "SNCU Charges",
      "Neo Natal Care",
      "Phototherapy",
      "B/O Sunita Bed",
      "Babies Cot",
      "Baby Cot",
    ])
      for (const rows of [[nursing("3"), nursing("4")], [nursing("3", 10)]])
        expect(
          check("DAILY-EXCESS", [
            ...stay,
            bed("1", "Private Ward Bed"),
            bed("2", name),
            ...rows,
          ]),
          name,
        ).toEqual(unclear);
  });

  test("does not run where only the mother's side names a birth", () => {
    for (const name of ["Maternity Suite", "LSCS Package"])
      expect(
        check("DAILY-EXCESS", [...stay, bed("1", name), nursing("2", 10)]),
        name,
      ).toEqual(unclear);
  });

  test("does not run beside a birth, however it is spelled", () => {
    for (const name of [
      "Caesarean Section",
      "Caesarian Section",
      "Cesarian",
      "C.Section",
      "L.S.C.S. Charges",
      "N.Delivery",
      "Normal.Delivery",
      "Proc.LSCS",
      "NVD Charges",
      "Normal Vaginal Birth",
      "Episiotomy",
    ])
      for (const rows of [[nursing("3"), nursing("4")], [nursing("3", 10)]])
        for (const where of ["Private Ward Bed", "NICU Bed"])
          expect(
            check("DAILY-EXCESS", [
              ...stay,
              bed("1", where),
              row("2", name, "1", "30000.00", "30000.00"),
              ...rows,
            ]),
            `${name}, ${where}`,
          ).toEqual(unclear);
  });

  test("still runs beside a feeding tube, which adults have too", () => {
    expect(
      check("DAILY-EXCESS", [
        ...stay,
        bed("1", "Private Ward Bed"),
        row("2", "Infant Feeding Tube", "1", "100.00", "100.00"),
        nursing("3", 10),
      ]).found,
    ).toEqual([320_000]);
  });

  test("still finds too many days for one patient", () => {
    for (const name of ["Private Ward Bed", "NICU Bed"])
      expect(
        check("DAILY-EXCESS", [...stay, bed("1", name), nursing("2", 10)])
          .found,
        name,
      ).toEqual([320_000]);
  });
});
