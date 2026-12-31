import { itemOf, spelledAs } from "../item-of";
import type { Items } from "../items";
import { sourceOf, type BillRecord, type PageRecord } from "../reading";
import { seePage } from "./see-page";
import { settleBill, type Fixed } from "./settle-bill";
import type { AiReading, SeenPage, SeenRow } from "./types";

// A whole bill with photo pages, after all decisions, from everything that is saved of it.

/** A page that is copied from PDF text needs none of this. */
export const isPhoto = ({ handledAs }: PageRecord) => handledAs === "photo";

/** The cut-outs of a page that were read, then the whole page if they were not enough. The looks are not among them. */
export const readingsOfPage = ({
  results,
  ai,
  crops = [],
}: PageRecord): AiReading[] => [
  ...crops.flatMap(({ want, around, page }) =>
    page
      ? [{ reader: "ai_2" as const, page, only: { want, ids: around } }]
      : [],
  ),
  ...(results.O3?.ok && ai
    ? [{ reader: "ai_1" as const, page: ai, only: null }]
    : []),
];

/**
 * What AI saw of a page, in the order in which it was asked. A row that AI found is known by its place in this order, so
 * what comes later never goes in between.
 */
export function readingsOf(
  { looks = [] }: BillRecord,
  record: PageRecord,
  number: number,
): AiReading[] {
  const own = readingsOfPage(record);
  const later = looks.flatMap(
    ({ page, look, want, why, around, reading, after = own.length }) =>
      // A "confirm" is a yes or no about a figure that is known. It is no vote.
      page === number && reading && why !== "confirm"
        ? [
            {
              after: Math.min(after, own.length),
              reading: {
                reader:
                  look === "check" ? ("ai_2" as const) : ("ai_3" as const),
                page: reading,
                only: { want, ids: around },
              },
            },
          ]
        : [],
  );
  return [...own, null].flatMap((one, i) => [
    ...later.flatMap(({ after, reading }) => (after === i ? [reading] : [])),
    ...(one ? [one] : []),
  ]);
}

/** The name of a row as a family sees it. */
export function nameOfRow({ text }: SeenRow, items: Items): string {
  const names = text.votes.flatMap(({ value }) => value ?? []);
  const name = text.value ?? "";
  return itemOf(names, null, items).itemId
    ? spelledAs(names, name, items)
    : name;
}

const valueOf = (row: SeenRow, name: "qty" | "rate" | "amount") => {
  const value = row.figures[name]?.value;
  return typeof value === "number" ? value : null;
};

/** The rows that the family set right, if they are still read as they were then. */
function fixedRows(
  { edits = [] }: BillRecord,
  records: PageRecord[],
  /** Before and after the sums. */
  seen: SeenPage[],
  pages: SeenPage[],
  items: Items,
): Fixed {
  const fixed: Fixed = new Map();
  for (const edit of edits) {
    const at = records.findIndex(
      ({ file, at }) => file === edit.file && at === edit.at,
    );
    const page = pages[at];
    // F5 Q16: answered by the founder on 30 December 2026. If the line is read differently since, what the family typed is dropped.
    if (!page?.photo || sourceOf(records[at]!) !== edit.was.source) continue;
    if (edit.row) {
      // The sums can work out a figure after another line was set right. So the row is known by what was read.
      const { id, ...read } = edit.row;
      const row = seen[at]!.rows.find((one) => one.id === id);
      if (
        row &&
        nameOfRow(row, items) === edit.was.text &&
        (["qtyMilli", "ratePaise", "amountPaise"] as const).every(
          (name) => row.read![name] === read[name],
        )
      )
        fixed.set(id, edit);
      continue;
    }
    const isIt = (row: SeenRow | undefined) =>
      !!row &&
      nameOfRow(row, items) === edit.was.text &&
      valueOf(row, "qty") === edit.was.qtyMilli &&
      valueOf(row, "rate") === edit.was.ratePaise &&
      valueOf(row, "amount") === edit.was.amountPaise;
    const own = page.rows[edit.line - 1];
    const same = page.rows.filter(isIt);
    const row = isIt(own) ? own : same.length === 1 ? same[0] : undefined;
    if (row) fixed.set(row.id, edit);
  }
  return fixed;
}

/** Null for a bill that is only PDF text: nothing about it changes. */
export function seeBill(
  bill: BillRecord,
  records: PageRecord[],
  items: Items,
): SeenPage[] | null {
  if (!records.some(isPhoto)) return null;
  let before: string | null = null;
  const seen = records.map((record, i) => {
    const page = seePage(
      i + 1,
      record,
      readingsOf(bill, record, i + 1),
      before,
      (name) => !!items.find(name),
    );
    before = page.section;
    return {
      ...page,
      rows: page.rows.map((row) => ({
        ...row,
        read: {
          qtyMilli: valueOf(row, "qty"),
          ratePaise: valueOf(row, "rate"),
          amountPaise: valueOf(row, "amount"),
        },
      })),
    };
  });
  const settled = settleBill(seen);
  const fixed = fixedRows(bill, records, seen, settled, items);
  return fixed.size ? settleBill(seen, fixed) : settled;
}
