import type { CheckBill, CheckLine } from "./types";

// Made-up bills for the tests of the checks.

export function line(changes: Partial<CheckLine> = {}): CheckLine {
  const at = changes.at ?? 1;
  const page = changes.page ?? 1;
  return {
    id: `${page}.${at}`,
    page,
    serial: at,
    at,
    section: "Pharmacy",
    category: "medicines",
    itemId: null,
    perDay: false,
    drug: null,
    text: "Paracetamol 650mg Tab",
    from: "2026-03-02",
    to: "2026-03-02",
    unit: null,
    qtyMilli: 2000,
    ratePaise: 500,
    mrpPaise: null,
    amountPaise: 1000,
    discount: null,
    tax: null,
    unreadFigures: [],
    corrected: false,
    ...changes,
  };
}

/** A stay of 5 nights, read completely, with nothing on it yet. */
export function emptyBill(changes: Partial<CheckBill> = {}): CheckBill {
  return {
    lines: [],
    subtotals: [],
    totals: {},
    totalPages: {},
    discountBasisPoints: null,
    partDiscount: false,
    discountInLines: false,
    receipts: [],
    otherPayments: false,
    paymentsPaise: [],
    advanceUnclear: false,
    taxUnclear: false,
    admitted: "2026-03-01",
    discharged: "2026-03-06",
    billDate: null,
    billType: "final",
    datesCorrected: false,
    pageNumbersSkip: false,
    gapPages: [],
    unreadRows: [],
    repeatedPages: false,
    pagesProven: true,
    ...changes,
  };
}
