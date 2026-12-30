import {
  checkIds,
  firstPage,
  newBill,
  newPage,
  readPdfPage,
  runChecks,
  rulesFile,
  toCheckBill,
  type Carry,
  type CheckBill,
  type Checked,
  type CheckId,
  type PageRecord,
  type RulesFile,
} from "@bill-check/core";
import { items } from "@bill-check/core/items";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { readPdfText } from "../readers/pdf-text";
import { billBytes, type Answers } from "./bills";

// The made-up bills as the checks see them, and a score sheet for each check.

/** An answer key as a bill. It was not read, so only the checks are tested with it. */
export function billOfKey(key: Answers): CheckBill {
  const { totals, header } = key;
  const has = (name: string) => totals[name] !== undefined;
  const seen = new Map<number, number>();
  return {
    lines: key.lines.map((line) => {
      const item = items.find(line.item);
      const at = (seen.get(line.page) ?? 0) + 1;
      seen.set(line.page, at);
      return {
        id: String(line.no),
        page: line.page,
        serial: line.no,
        at,
        section: line.section,
        category: item?.category ?? "admin_other",
        itemId: item?.id ?? null,
        perDay: item?.perDay ?? false,
        drug: item?.drug ? Object.values(item.drug).join("|") : null,
        text: line.item,
        from: line.date,
        to: line.end_date,
        unit: null,
        qtyMilli: line.qty * 1000,
        ratePaise: line.rate,
        mrpPaise: line.mrp,
        amountPaise: line.amount,
        discount: null,
        tax: null,
        unreadFigures: [],
        corrected: false,
      };
    }),
    subtotals: Object.entries(key.subtotals).map(([section, paise]) => ({
      section: section || null,
      paise,
      page: key.pages,
    })),
    // As for the subtotals: the made-up bills print their totals on the last page.
    totalPages: Object.fromEntries(
      Object.keys(totals).map((name) => [name, key.pages]),
    ),
    totals: {
      ...(has("gross") && { gross: totals.gross }),
      ...(totals.discount && { discount: totals.discount }),
      ...(has("net") && { net: totals.net }),
      ...(has("advance_credited") && { credited: totals.advance_credited }),
      ...(has("balance") && { balance: totals.balance }),
    },
    discountBasisPoints: totals.discount_percent
      ? totals.discount_percent * 100
      : null,
    partDiscount: false,
    discountInLines: false,
    receipts: (totals.receipts ?? []).map(({ no, amount }) => ({
      ref: no,
      paise: amount,
    })),
    otherPayments: false,
    paymentsPaise: [],
    advanceUnclear: false,
    taxUnclear: false,
    admitted: header.admitted,
    discharged: header.discharged,
    billDate: null,
    billType: "final",
    datesCorrected: false,
    pageNumbersSkip: false,
    gapPages: [],
    unreadRows: [],
    repeatedPages: false,
    pagesProven: true,
  };
}

/** A PDF read on the phone, as the app does it. */
export async function pagesOfPdf(file: string): Promise<PageRecord[]> {
  const task = pdfjs.getDocument({
    data: billBytes(file),
    password: "made-up-1234",
    verbosity: 0,
  });
  const pdf = await task.promise;
  const pages: PageRecord[] = [];
  let carry: Carry = firstPage;
  for (let n = 1; n <= pdf.numPages; n++) {
    const text = await readPdfText(await pdf.getPage(n), pdfjs.OPS);
    const reading = readPdfPage(text, carry);
    ({ carry } = reading);
    pages.push({
      ...newPage(1, n, "pdf"),
      pdf: reading,
      results: { P1: { ok: !reading.why, why: reading.why } },
    });
  }
  await task.destroy();
  return pages;
}

export const billOfPages = (pages: PageRecord[]) =>
  toCheckBill(newBill("test"), pages, items)!;

/** Every check live, to see what each one finds before it is set live. */
export const allLive: RulesFile = {
  ...rulesFile,
  rules: rulesFile.rules.map((rule) => ({ ...rule, setting: "live" })),
};

export type Score = {
  withError: number;
  without: number;
  expected: number;
  found: number;
  missed: string[];
  extra: string[];
};

/** One row for each check. "Extra" is a point that no answer key expects. */
export function scoreSheet(
  bills: {
    key: Answers;
    bill: CheckBill;
    lineNo: (id: string) => number;
    /** The points of a photo bill, which are not only what the checks say. */
    checked?: Checked;
  }[],
) {
  const sheet = Object.fromEntries(
    checkIds.map((id) => [
      id,
      {
        withError: 0,
        without: 0,
        expected: 0,
        found: 0,
        missed: [],
        extra: [],
      },
    ]),
  ) as unknown as Record<CheckId, Score>;
  for (const { key, bill, lineNo, checked } of bills) {
    const { findings, notRun } = checked ?? runChecks(bill, allLive);
    const { expected_findings = [], may_also_flag = [] } = key;
    for (const id of checkIds) {
      const score = sheet[id];
      const wanted = expected_findings.filter(({ check }) => check === id);
      const points = findings.filter(({ checkId }) => checkId === id);
      if (wanted.length) score.withError++;
      else if (!may_also_flag.includes(id)) score.without++;
      score.expected += wanted.length;
      const lines = points.map((point) => point.lineIds.map(lineNo));
      const covers = (at: number, { line, where }: (typeof wanted)[number]) =>
        line !== undefined && line !== null
          ? lines[at]!.includes(line)
          : // A check with several points about totals names which one in its group.
            !["CAL-02", "CAL-07"].includes(id) ||
            points[at]!.key.toLowerCase() === `${id} ${where}`.toLowerCase();
      for (const one of wanted) {
        const stronger = {
          "Worth asking": "worth_asking",
          "Likely error": "likely_error",
        }[one.class ?? ""];
        if (
          points.some(
            (point, at) =>
              covers(at, one) && (!stronger || point.class === stronger),
          )
        )
          score.found++;
        else score.missed.push(`${key.bill} ${one.line ?? one.where}`);
      }
      const rows = notRun.filter(
        ({ checkId, reason }) => checkId === id && reason !== "switched_off",
      );
      // "CAL-02 Pharmacy" is one section, and "CAL-07 balance" a part of a check.
      for (const name of key.expected_not_run ?? []) {
        const [check, ...part] = name.split(" ");
        const section =
          id === "CAL-02"
            ? part.join(" ")
            : part[0] === "balance"
              ? "Balance"
              : "";
        if (
          check === id &&
          !rows.some(
            (row) =>
              !section || row.section?.toLowerCase() === section.toLowerCase(),
          )
        )
          score.missed.push(`${key.bill}: ${name} not listed as not run`);
      }
      for (const { check, line } of key.unchecked_lines ?? [])
        if (
          check === id &&
          !rows.some(({ lineIds }) => lineIds.map(lineNo).includes(line))
        )
          score.missed.push(`${key.bill} ${line}: not listed as unchecked`);
      if (may_also_flag.includes(id)) continue;
      points.forEach((point, at) => {
        if (!wanted.some((one) => covers(at, one)))
          score.extra.push(`${key.bill} ${point.key}`);
      });
    }
  }
  return sheet;
}
