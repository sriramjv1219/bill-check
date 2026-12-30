import { toMoney } from "../device-reading/figures";
import type { IsoDate, Reader, ReadPage, TotalName, Vote } from "../schema";
import { pageOf, type PageRecord } from "../reading";
import { isRegional, rowOfPdf, rowsOfPhoto, totalsOfPhoto } from "./drafts";
import type { AiReading, Gap, SeenPage, SeenRow, SeenTotal } from "./types";
import { exact, resolve } from "./votes";

// One page with what every reading says of it.

function pdfPage(
  number: number,
  read: ReadPage,
  before: string | null,
): SeenPage {
  const rows: SeenRow[] = [];
  const gaps: Gap[] = [];
  let section = before;
  const gapsAt = (place: number) => {
    for (const { afterRow, reason } of read.unread)
      if (
        Math.min(Math.max(Math.floor(afterRow), 0), read.rows.length) === place
      )
        gaps.push({
          after: rows.at(-1)?.id ?? null,
          reason: reason === "language" ? "language" : "other",
        });
  };
  gapsAt(0);
  for (const [i, row] of read.rows.entries()) {
    section = row.section ?? section;
    if (isRegional(row.text))
      gaps.push({ after: rows.at(-1)?.id ?? null, reason: "language" });
    else rows.push(rowOfPdf(row, i, number, section));
    gapsAt(i + 1);
  }
  const total = (
    id: string,
    name: SeenTotal["name"],
    amount: string,
    more: Partial<SeenTotal> = {},
  ): SeenTotal[] => {
    const paise = toMoney(amount);
    return paise === null
      ? []
      : [
          {
            id: `${number}.${id}`,
            page: number,
            exact: true,
            name,
            of: null,
            date: null,
            top: null,
            bottom: null,
            figure: exact(paise),
            ...more,
          },
        ];
  };
  const parts = read.parts ?? [];
  return {
    number,
    photo: false,
    rows,
    gaps,
    totals: [
      ...Object.entries(read.totals).flatMap(([name, amount]) =>
        parts.some((part) => part.name === name)
          ? []
          : total(name, name as TotalName, amount),
      ),
      ...parts.flatMap(({ name, label, amount }, i) =>
        total(`p${i}`, name, amount, { part: label }),
      ),
      ...read.subtotals.flatMap(({ section, amount }, i) =>
        total(`s${i}`, "subtotal", amount, { of: section }),
      ),
      ...read.receipts.flatMap(({ ref, date, amount }, i) =>
        total(`r${i}`, "receipt", amount, { of: ref, date }),
      ),
    ],
    percent: exact(read.discountPercent),
    admitted: exact(read.header?.admitted ?? null),
    discharged: exact(read.header?.discharged ?? null),
    removed: [],
  };
}

const percentKey = (text: string) =>
  /^\s*(\d+(?:\.\d+)?)\s*%?\s*$/.exec(text)?.[1]?.replace(/\.0+$/, "") ?? text;

/**
 * A page as all its readings see it. "readings" is what AI saw of it. "before" is the heading that goes on from the page
 * before. "isKnown" tells whether a name is in our list, so that it is English.
 */
export function seePage(
  number: number,
  record: PageRecord,
  readings: AiReading[],
  before: string | null,
  isKnown: (name: string) => boolean,
): SeenPage {
  const { results, photo } = record;
  const copied = record.handledAs === "pdf" ? pageOf(record) : null;
  if (copied) return pdfPage(number, copied, before);
  // AI can say that the page is no bill. Then nothing on it counts.
  const isNoBill = results.O3?.ok && !record.ai?.isBill;
  const phone = isNoBill ? null : photo;
  const looks = isNoBill ? [] : readings;
  const { rows, gaps } = rowsOfPhoto(
    phone,
    looks,
    number,
    before,
    record.cutOff,
    isKnown,
  );
  // A page that nobody finished can have more rows than those that were seen.
  if (!results.O1?.ok && !results.O3?.ok) {
    gaps.push({ after: null, reason: "other" });
    if (rows.length) gaps.push({ after: rows.at(-1)!.id, reason: "other" });
  }
  const headers = looks.filter(({ only }) => !only || only.want === "dates");
  const day = (field: "admitted" | "discharged") => {
    const votes: Vote<IsoDate>[] = [
      ...(phone?.headers ?? []).map(({ reader, page }) => ({
        reader: reader as Reader,
        value: page.header?.[field] ?? null,
      })),
      ...headers.map(({ reader, page }) => ({
        reader,
        value: page.header?.[field] ?? null,
      })),
    ];
    return resolve(votes);
  };
  return {
    number,
    photo: true,
    rows,
    gaps,
    totals: totalsOfPhoto(phone, looks, number),
    percent: resolve(
      [
        ...(phone?.notes ?? []).map(({ reader, discountPercent }) => ({
          reader: reader as Reader,
          value: discountPercent,
        })),
        ...looks
          .filter(({ only }) => !only || only.want === "totals")
          .map(({ reader, page }) => ({ reader, value: page.discountPercent })),
      ],
      percentKey,
    ),
    admitted: day("admitted"),
    discharged: day("discharged"),
    removed: [],
  };
}
