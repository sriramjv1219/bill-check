import { toMoney } from "../device-reading/figures";
import type { Reader, ReadPage, TotalName, Vote, VotedTotal } from "../schema";
import { pageOf, type PageRecord } from "../reading";
import {
  isRegional,
  percentKey,
  rowOfPdf,
  rowsOfPhoto,
  totalsOfPhoto,
} from "./drafts";
import type {
  AiReading,
  Figure,
  Gap,
  SeenPage,
  SeenRow,
  SeenTotal,
} from "./types";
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
    section = row.carried ? before : (row.section ?? section);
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
      ...read.subtotals.flatMap(({ section, carried, amount }, i) =>
        total(`s${i}`, "subtotal", amount, {
          of: carried ? before : section,
        }),
      ),
      ...read.receipts.flatMap(({ ref, date, amount }, i) =>
        total(`r${i}`, "receipt", amount, { of: ref, date }),
      ),
    ],
    percent: exact(read.discountPercent),
    admitted: exact(read.header?.admitted ?? null),
    discharged: exact(read.header?.discharged ?? null),
    billDate: exact(read.header?.billDate ?? null),
    billType: exact(read.header?.billType ?? null),
    printedPage: exact(read.printedPage),
    printedPages: exact(read.printedPages),
    section: read.lastHeading ?? section,
    isUnfinished: false,
    removed: [],
  };
}

/** F4 S59.4: a bare subtotal goes with the heading of the page that now stands before, as a row does. */
function underHeading(
  { other, ...total }: VotedTotal,
  before: string | null,
): VotedTotal {
  return {
    ...total,
    ...(total.carried && { of: before }),
    ...(other && {
      other: other.carried ? { ...other, of: before } : other,
    }),
  };
}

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
  const { rows, gaps, section } = rowsOfPhoto(
    phone,
    looks,
    number,
    before,
    record.cutOff,
    isKnown,
  );
  /** Something that the top of the page says. AI tells it of a whole page, and the stay also of a cut-out. */
  const told = <T>(
    of: (
      page: Pick<ReadPage, "header" | "printedPage" | "printedPages">,
    ) => T | null | undefined,
    alsoOf?: "dates",
  ): Figure<T> =>
    resolve(
      [
        ...(phone?.headers ?? []),
        ...looks.filter(({ only }) => !only || only.want === alsoOf),
      ].map(({ reader, page }): Vote<T> => ({
        reader: reader as Reader,
        value: of(page) ?? null,
      })),
    );
  return {
    number,
    photo: true,
    rows,
    gaps,
    totals: totalsOfPhoto(
      phone && {
        ...phone,
        totals: phone.totals.map((one) => underHeading(one, before)),
      },
      looks,
      number,
    ),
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
    admitted: told(({ header }) => header?.admitted, "dates"),
    discharged: told(({ header }) => header?.discharged, "dates"),
    billDate: told(({ header }) => header?.billDate, "dates"),
    billType: told(({ header }) => header?.billType),
    printedPage: told(({ printedPage }) => printedPage),
    printedPages: told(({ printedPages }) => printedPages),
    section: section ?? before,
    isUnfinished: !results.O1?.ok && !results.O3?.ok,
    removed: [],
  };
}
