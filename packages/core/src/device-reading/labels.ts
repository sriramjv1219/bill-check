import sections from "../data/sections.json" with { type: "json" };
import totals from "../data/totals.json" with { type: "json" };
import type { TotalName } from "../schema";
import { alike, headingOf } from "./columns";
import { hasPaise, monthName, toDates } from "./figures";

// Knows the words that stand before a total, a subtotal or a receipt, and the names of sections.

/** Lower case, with single spaces and without punctuation. */
export const simple = (text: string) =>
  text
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9%]+/g, " ")
    .trim();

/** On a photo, a word may have a wrong letter. */
const same = (a: string, b: string, loose: boolean) => {
  const [x, y] = [a.replaceAll(" ", ""), b.replaceAll(" ", "")];
  return x === y || (loose && y.length > 4 && alike(x, y) >= 0.8);
};

const names = Object.values(sections).flat();

/** Whether a text is one of these names of sections. On a photo, a letter may be wrong. */
export function isNamed(text: string, sections: string[], loose: boolean) {
  const found = simple(text);
  return sections.some((name) => same(found, simple(name), loose));
}

/** Whether a text is the name of a section: one from our list, or one that this bill has used before. */
export const isSection = (text: string, used: string[], loose: boolean) =>
  names.includes(simple(text)) ||
  isNamed(text, used, loose) ||
  (loose && isNamed(text, names, true));

const labels = Object.entries(totals).flatMap(([name, texts]) =>
  texts.map((text) => ({ name: name as TotalName, text })),
);

/** Words that make an amount a total, and not the price of something. */
const ofTotals = new Set(
  "total net gross grand bill amount amt value sum final payable to be paid the of".split(
    " ",
  ),
);
/** What the words before "discount" say of an amount. After it, the discount is off already. */
const besideDiscount: Record<string, TotalName | null> = {
  after: "net",
  less: "net",
  with: "net",
  including: "net",
  before: "gross",
  without: "gross",
  excluding: "gross",
  no: null,
  not: null,
  nil: null,
};

/**
 * What an amount before or after a discount is, such as "Amount after discount". Null if it is no total, such as
 * "Consultation after discount", which is the price of something. Undefined if the label is not about such an amount.
 */
function besideOf(label: string, loose: boolean): TotalName | null | undefined {
  const words = label.split(" ");
  if (!same(words.pop()!, "discount", loose)) return undefined;
  for (const [at, word] of words.entries())
    for (const [beside, name] of Object.entries(besideDiscount))
      if (same(word, beside, loose))
        return words
          .slice(0, at)
          .every((one) =>
            [...ofTotals].some((known) => same(one, known, loose)),
          )
          ? name
          : null;
  return undefined;
}

/**
 * The total that a label names, such as "Less: Discount (5%)". A refund is a balance below zero. "part" is the label of
 * an amount that is not the whole answer: one discount of several, or an amount before or after a discount.
 */
export function totalOf(
  text: string,
  loose: boolean,
): {
  name: TotalName;
  percent: string | null;
  refund: boolean;
  part?: string;
} | null {
  const percent = /(\d{1,2}(?:\.\d{1,2})?)\s*%/.exec(text)?.[1] ?? null;
  const found = simple(text.replace(/\(?\s*\d{1,2}(\.\d{1,2})?\s*%\s*\)?/, " "))
    .replace(/^(less|add|plus|minus) /, "")
    .replace(/ (rs|inr)$/, "");
  if (!found) return null;
  const refund = /refund/.test(found);
  if (same(found, "grand total", loose))
    return { name: "gross", percent, refund };
  const named = (loose: boolean) =>
    labels.find((label) => same(found, label.text, loose))?.name;
  const exact = named(false);
  if (exact) return { name: exact, percent, refund };
  const beside = besideOf(found, loose);
  if (beside !== undefined)
    return beside && { name: beside, percent, refund, part: found };
  const much = named(loose);
  if (much) return { name: much, percent, refund };
  // Who gives it stands before it: "Hospital Discount". There can be several.
  const last = /^(?:[a-z]+ ){1,3}([a-z]+)$/.exec(found)?.[1];
  return last && same(last, "discount", loose)
    ? { name: "discount", percent, refund, part: found }
    : null;
}

/**
 * The section of a subtotal, "" if the line does not name one, or null if it is not a subtotal. "Total" alone is not:
 * it needs the name of a section after it.
 */
export function subtotalOf(
  text: string,
  used: string[],
  loose: boolean,
): string | null {
  const start =
    /^\s*(sub\s*-?\s*total|section\s*total|total)\b[\s:.\-–]*/i.exec(text);
  if (!start) return null;
  const rest = text.slice(start[0].length).trim();
  if (/^total$/i.test(start[1]!.trim()))
    return rest && isSection(rest, used, loose) ? rest : null;
  return rest;
}

/** What a page adds up to, or takes over from the page before. It is counted already, so it is no charge. */
const carried = [
  "page total",
  "total of this page",
  "total of page",
  "this page total",
  "previous page total",
  ...["carried", "brought", "carry", "bring"].flatMap((word) =>
    ["", "total ", "amount ", "page total "].flatMap((before) =>
      ["forward", "over", "fwd"].map((after) => `${before}${word} ${after}`),
    ),
  ),
  "total c f",
  "total b f",
  "c f",
  "b f",
];

/**
 * How a bill splits its total between those who pay. None of these is a charge. Who pays what is not one of the totals
 * that are shown: "Advance paid" and "Balance" would not be true of all of them.
 */
const payers = [
  "paid by patient",
  "paid by tpa",
  "paid by insurance",
  "patient payable",
  "payable by patient",
  "patient share",
  "tpa payable",
  "payable by tpa",
  "insurance payable",
  "insurance approved amount",
  "tpa approved amount",
  "approved amount",
];

/** A line that has an amount, but is no charge: it is counted already, or says who pays. */
export function isNoCharge(text: string, loose: boolean): boolean {
  const found = simple(text).replace(/ (rs|inr)$/, "");
  return [...carried, ...payers].some((label) =>
    // "Patient Care" and "Patient Shave" are charges, and too much like it.
    same(found, label, loose && label !== "patient share"),
  );
}

/** Whether a line says who pays a part of the bill. */
export function saysWhoPays(text: string, loose: boolean): boolean {
  const found = simple(text).replace(/ (rs|inr)$/, "");
  return (
    // Show less: any of these words means that the balance cannot be worked out.
    /\b(paid by|payable by|tpa|insurer|insurance|patient (share|payable)|patient paid|amount (paid|received)|approved amount)\b/.test(
      found,
    ) ||
    payers.some((label) =>
      same(found, label, loose && label !== "patient share"),
    )
  );
}

/**
 * Whether a line speaks of an insurer, a scheme or a claim, however it is worded. A fee of the hospital for its work on
 * a claim is a charge.
 */
export function speaksOfInsurer(text: string): boolean {
  const found = simple(text);
  return (
    /\b(tpa|insurer|insurance|mediclaim|cashless|claims?|pmjay|ayushman|cghs|echs|esic?)\b/.test(
      found,
    ) && // A quantity can touch the name: "Charges1".
    !/\b(charge|fee)s?(?![a-z])/.test(found)
  );
}

/** Whether a line gives a number or a name of the patient's cover, such as "Policy No", and no money. */
export function namesPatientNumber(text: string): boolean {
  const found = simple(text);
  return (
    /\b(no|number|id|ref|reference|code|name|policy|card)\b/.test(found) &&
    // "Approval No" and "Claim No" are numbers. "Policy Claim" is money.
    !/\b(amount|amt|approved|paid|payable|payment|share|received|deducted|settled|settlement|credit|credited|less|adjusted|(approval|claim)(?! (no|number|id|ref|reference|code)\b))\b/.test(
      found,
    )
  );
}

/**
 * Whether such a line says what was paid. An amount that is only approved, claimed, payable or a share is not money
 * that was paid.
 */
export function saysWasPaid(text: string): boolean {
  const found = simple(text);
  return (
    /\b(paid by|patient paid)\b/.test(found) &&
    !/\b(not|to be|approved|estimated?|claim(ed)?|payable|share|pending|expected|refund(ed)?|will|due|awaited)\b/.test(
      found,
    )
  );
}

/** A receipt number such as R0121, RCP-2291 or 004512/26. */
const reference = /\b(?=[a-z0-9/-]*\d{3})[a-z]{0,5}[-/]?\d{3,}(?:[-/]\d+)*\b/i;
const day = new RegExp(
  String.raw`\b\d{1,2}[-/. ](\d{1,2}|[a-z]{3}|${monthName})\.?[-/. ]\s?\d{2,4}\b`,
  "i",
);

/** How a receipt number begins. "Dolo-650" and "Ward-302" look alike, but are charges. */
const receiptNumber = /^(r|rc|rv|rec|rct|rcp|rcpt|adv|dep)[-/]?\d/i;
/** What can stand beside a receipt. With any other word, such as "Advance Life Support", it is a charge. */
const besideReceipt = new Set(
  (
    "receipt receipts advance advances deposit deposits security payment paid received adjusted less amount total rs inr " +
    "no nos number ref dt date dated on by of via vide through for and to the in from " +
    "cash card upi cheque chq dd neft rtgs imps online bank transfer credit debit mode pos swipe " +
    "phonepe gpay google pay paytm bhim hdfc sbi icici axis kotak canara pnb " +
    "ip op inpatient outpatient patient party self family against admission initial interim further bill"
  ).split(" "),
);
const isBesideReceipt = (word: string, loose: boolean) =>
  besideReceipt.has(word) ||
  (loose &&
    word.length > 3 &&
    [...besideReceipt].some((one) => alike(word, one) >= 0.7));

/** The number of a receipt, or null if the text is not about one. It needs two signs, not only a number. */
export function receiptOf(text: string, loose = false): string | null {
  if (loose)
    // "RO121" is R0121.
    text = text.replace(
      /\b([a-z]{1,4})([0-9OQ]{3,})\b/gi,
      (all, letters, rest) =>
        /\d/.test(rest) ? letters + rest.replace(/[OQ]/gi, "0") : all,
    );
  const word = /\b(receipt|advance|deposit)\b/i.test(text);
  const dated = day.test(text);
  const ref = reference.exec(text.replace(day, " "))?.[0] ?? null;
  // A number that is printed like one of a receipt, beside the word for it. Who paid or how does not matter then.
  if (word && ref && (receiptNumber.test(ref) || /\breceipt\b/i.test(text)))
    return ref;
  const rest = simple(text.replace(day, " ").replace(ref ?? "", " "));
  const others = rest.match(/[a-z]{2,}/g) ?? [];
  if (!others.every((one) => isBesideReceipt(one, loose))) return null;
  if (ref && /[a-z]/i.test(ref) && (word || (dated && receiptNumber.test(ref))))
    return ref;
  return word && (ref || dated) ? (ref ?? "") : null;
}

/** Whether a text says only that something was paid before, such as "Advance" or "Deposit Receipt". */
export function saysPaid(text: string, loose: boolean): boolean {
  const words = simple(text).match(/[a-z]{2,}/g) ?? [];
  return (
    words.some((word) =>
      ["advance", "deposit", "receipt"].some((one) => same(word, one, loose)),
    ) && words.every((word) => isBesideReceipt(word, loose))
  );
}

/** Whether a text is something that only a page the right way up gives: money, a date, a heading or a total. */
export const looksRead = (text: string) =>
  hasPaise(text) ||
  toDates(text) !== null ||
  (text.length > 2 && headingOf(text, false) !== null) ||
  totalOf(text, false) !== null;
