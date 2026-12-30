// What a point says. Every sentence is a fixed template with blanks for figures, and a test runs each one through the
// blocked words. The sentences for a new check are drafts: see Q2 in docs/features/F3-open-questions.md.

import type { CheckId } from "../checks/types";

type Values = Record<string, string>;
export type Point = { what: (v: Values) => string; why: string; ask: string };

const rowsAgree = "The quantity, rate and amount on one row should agree.";
const finalAgree = "The final figures of the bill should agree.";
const checkThis = "Could you please check this?";
/** A sentence about a total, with the page on which it is printed, if that is known. */
const onPage = (v: Values, text: string) =>
  v.page ? `Page ${v.page}: ${text[0]!.toLowerCase()}${text.slice(1)}` : text;
const total = (v: Values, what: string) =>
  onPage(
    v,
    `The ${what} add up to ${v.sum}, but the total of the bill is ${v.printed}.`,
  );
const nights = (v: Values) => `${v.nights} night${v.nights === "1" ? "" : "s"}`;
const rate = (v: Values) =>
  `${v.place}: the rate is ${v.rate}, and the MRP printed on the bill is ${v.mrp}.`;

/** "Page 2, row 14", or "Page 2, line 3" on a bill without row numbers. */
export const place = (page: number, serial: number | null, at: number) =>
  `Page ${page}, ${serial === null ? `line ${at}` : `row ${serial}`}`;

export const points = {
  quantityRate: {
    what: (v) =>
      `${v.place}: ${v.qty} × ${v.rate} comes to ${v.due}, but the bill appears to charge ${v.amount}.`,
    why: rowsAgree,
    ask: checkThis,
  },
  quantityRateLess: {
    what: (v) =>
      `${v.place}: after the discount and tax printed on the line, ${v.qty} × ${v.rate} comes to ${v.due}, but the bill appears to charge ${v.amount}.`,
    why: rowsAgree,
    ask: checkThis,
  },
  subtotal: {
    what: (v) =>
      `Page ${v.page}: the rows under "${v.section}" add up to ${v.sum}, but the subtotal printed is ${v.printed}.`,
    why: "A subtotal should be the sum of its rows.",
    ask: "Could you please check this subtotal?",
  },
  totalOfSubtotals: {
    what: (v) => total(v, "subtotals"),
    why: "The total should be the sum of what is listed.",
    ask: "Could you please check the total?",
  },
  totalOfRows: {
    what: (v) => total(v, "rows"),
    why: "The total should be the sum of what is listed.",
    ask: "Could you please check the total?",
  },
  discount: {
    what: (v) =>
      onPage(
        v,
        `The bill says a discount of ${v.percent}, which is ${v.due}. The discount given appears to be ${v.given}.`,
      ),
    why: "The discount given is less than the percentage printed.",
    ask: "Could you please check the discount?",
  },
  advance: {
    what: (v) =>
      onPage(
        v,
        `The advance receipts on the bill add up to ${v.sum}, but the advance taken off is ${v.credited}.`,
      ),
    why: "Each advance paid should be taken off the bill.",
    ask: "Could you please check that every advance is counted?",
  },
  balancePaid: {
    what: (v) =>
      onPage(
        v,
        `The amount to pay less the advance and the other payments comes to ${v.due}, but the balance printed is ${v.printed}.`,
      ),
    why: finalAgree,
    ask: "Could you please check the balance and the payments counted in it?",
  },
  littleDetail: {
    what: (v) =>
      `${v.place}: ${v.item}, ${v.amount}, is listed as a miscellaneous or sundry charge.`,
    why: "The bill may not say fully what this charge covers.",
    ask: "Could you tell us what it is for?",
  },
  advanceMore: {
    what: (v) =>
      onPage(
        v,
        `The advance receipts on the bill add up to ${v.sum}, but the advance taken off is ${v.credited}, which is more.`,
      ),
    why: "Some receipts may not be listed on the bill.",
    ask: "Could you please confirm the advance amount?",
  },
  net: {
    what: (v) =>
      onPage(
        v,
        `The total, discount, tax and round-off come to ${v.due}, but the amount to pay is ${v.printed}.`,
      ),
    why: finalAgree,
    ask: "Could you please check the final amount?",
  },
  balance: {
    what: (v) =>
      onPage(
        v,
        `The amount to pay less the advance comes to ${v.due}, but the balance printed is ${v.printed}.`,
      ),
    why: finalAgree,
    ask: "Could you please check the final amount?",
  },
  overMrp: {
    what: rate,
    why: "The rate appears higher than the MRP printed beside it.",
    ask: "Could you please check the rate?",
  },
  overMrpPack: {
    what: rate,
    why: "The MRP may be for a different pack size.",
    ask: "Could you confirm the pack size and the rate?",
  },
  roomDays: {
    what: (v) =>
      `${v.place}: the bill lists ${v.days} room days for a stay of ${nights(v)}.`,
    why: "Hospitals count days in different ways, so this may have a simple explanation.",
    ask: "Could you explain how the days were counted?",
  },
  outsideStay: {
    what: (v) =>
      `${v.place}: this charge is dated ${v.date}, and the stay is ${v.from} to ${v.to}.`,
    why: "The date is outside the stay printed on the bill.",
    ask: "Could you please check the date of this charge?",
  },
  outsideBill: {
    what: (v) =>
      `${v.place}: this charge is dated ${v.date}, and the bill is for ${v.from} to ${v.to}.`,
    why: "The date is outside the stay printed on the bill.",
    ask: "Could you please check the date of this charge?",
  },
  rateChange: {
    what: (v) =>
      `${v.place}: ${v.item} is charged at ${v.high} a day here, and at ${v.low} a day on ${v.other}.`,
    why: "The rate of the same room changes during the stay.",
    ask: "Could you explain why the rate changed?",
  },
  twoRooms: {
    what: (v) =>
      `${v.place} and ${v.other}: two rooms appear to be charged for ${v.date}.`,
    why: "On the day of a move, both may have been used.",
    ask: "Could you explain how the two rooms were charged?",
  },
  dailyExcess: {
    what: (v) =>
      `${v.place}: ${v.item} is charged for ${v.days} days for a stay of ${nights(v)}.`,
    why: "A daily charge is usually for no more days than the stay.",
    ask: "Could you explain how the days were counted?",
  },
  repeat: {
    what: (v) =>
      `Page ${v.page}, rows ${v.a} and ${v.b}: ${v.item} appears twice on ${v.date}, with the same quantity and rate.`,
    why: "It may have been done twice, or entered twice.",
    ask: "Could you confirm whether both are correct?",
  },
  repeatApart: {
    what: (v) =>
      `${v.place} and ${v.other}: ${v.item} appears twice on ${v.date}, with the same quantity and rate.`,
    why: "It may have been done twice, or entered twice.",
    ask: "Could you confirm whether both are correct?",
  },
  medicineRates: {
    what: (v) =>
      `${v.place}: ${v.item} is charged at ${v.high}, and at ${v.low} on ${v.other}.`,
    why: "The same medicine has more than one rate on this bill.",
    ask: "Could you explain the difference?",
  },
  noDetail: {
    what: (v) => `${v.place}: ${v.item}, ${v.amount}, has no further detail.`,
    why: "The bill does not say what this charge covers.",
    ask: "Could you tell us what it is for?",
  },
} satisfies Record<string, Point>;

export type Template = keyof typeof points;

/** The paper that a point asks for, one for each check. */
export const papers: Record<CheckId, string> = {
  "CAL-01": "Itemised bill showing quantity and rate",
  "CAL-02": "Breakup of that section",
  "CAL-03": "Section-wise breakup of the total",
  "CAL-04": "Written note of the discount agreed",
  "CAL-06": "Your advance payment receipts",
  "CAL-07": "Final bill calculation, with tax and advances",
  "RX-01": "Pharmacy bill showing MRP and batch",
  "CON-04": "Pharmacy bill showing MRP and batch",
  "RX-03": "Pharmacy bills for both dates",
  "RM-02": "Room rate list and room change record",
  "DUP-01": "Dated record of when it was given or used",
  "LOS-03": "Dated order or issue slip for the item",
  "LOS-01": "Discharge summary, or the room and bed record",
  "ROOM-OVERLAP": "Discharge summary, or the room and bed record",
  "DAILY-EXCESS": "Day-by-day record of the charge",
  UNEXPLAINED: "Itemised breakup of the charge",
};

export const whoToAsk = {
  hospital: "Ask the hospital.",
  complex:
    "Complex: consider professional advice. You can also ask the hospital about this charge.",
};
