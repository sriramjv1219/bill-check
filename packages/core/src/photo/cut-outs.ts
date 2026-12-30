import { median } from "../device-reading/lines";
import type { Target } from "../device-reading/ladder";
import type { Items } from "../items";
import type { LookTarget, PageRecord } from "../reading";
import { stayFields, type StayField } from "./stay";
import type { SeenPage, SeenRow, SeenTotal } from "./types";
import { nameOfRow } from "./whole-bill";

// Which part of a page AI looks at once more. The places are in % of the height of the upright and straight page. A
// place is never guessed: without one, the whole page is sent, and only what is wanted is asked for.

export type Part = { top: number; bottom: number };

export type CutOut = {
  want: LookTarget["want"];
  ids: string[];
  /** Every row or total that the picture holds, from top to bottom. */
  around: string[];
  /** The strips of the page, from top to bottom, one below the other. Null: the whole page. */
  parts: Part[] | null;
  /** What the request names. Never a figure that was read, and never a date. */
  items: string[];
};

const neighbours = 3;
/** Rows that are further apart than this are cut out apart. */
const mostBetween = 10;
const linesAround = 2;
const topQuarter = { top: 0, bottom: 25 };

const namesOfDates: Record<StayField, string> = {
  admitted: "Date of admission",
  discharged: "Date of discharge",
  billDate: "Bill date",
};
const namesOfTotals: Record<SeenTotal["name"], string> = {
  subtotal: "Subtotal",
  receipt: "Receipt",
  gross: "Total",
  discount: "Discount",
  tax: "Tax",
  roundOff: "Round off",
  net: "Amount to pay",
  credited: "Advance",
  balance: "Balance",
};

/** Money or a date that slipped into a name. "500ml" is a part of the name. */
const withoutFigures = (name: string) =>
  name
    .replace(/\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}/g, " ")
    .replace(
      /(rs\.?\s*|₹\s*)?\d[\d,]*\.\d{2}(?!\d|\s*(?:mg|ml|g|l|mm|cm|%))/gi,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);

type Placed = { top: number; bottom: number };
const hasPlace = <T extends { top: number | null; bottom: number | null }>(
  one: T,
): one is T & Placed => one.top !== null && one.bottom !== null;

/** Strips that touch become one, so that nothing is in the picture twice. */
function joined(parts: Part[]): Part[] {
  const all: Part[] = [];
  for (const { top, bottom } of parts.toSorted((a, b) => a.top - b.top)) {
    const part = { top: Math.max(0, top), bottom: Math.min(100, bottom) };
    const last = all.at(-1);
    if (last && part.top <= last.bottom)
      last.bottom = Math.max(last.bottom, part.bottom);
    else all.push(part);
  }
  return all;
}

/** From the first row to the last of each block, by their numbers in the list. */
function blocksOf(at: number[], count: number) {
  const blocks: { from: number; to: number }[] = [];
  for (const i of at) {
    const last = blocks.at(-1);
    if (last && i - (last.to - neighbours) <= mostBetween)
      last.to = i + neighbours;
    else blocks.push({ from: i - neighbours, to: i + neighbours });
  }
  return blocks.map(({ from, to }) => ({
    from: Math.max(0, from),
    to: Math.min(count - 1, to),
  }));
}

/** AI saw the photo as it was taken, so its places fit only a page that lies straight in it. */
const isStraight = ({ pose }: PageRecord) =>
  !pose || (pose.turn === 0 && pose.tilt === 0);

export function cutOutOf(
  page: SeenPage,
  record: PageRecord,
  { want, ids }: Pick<Target, "want" | "ids">,
  items: Items,
  /** The whole bill: another page can say that it is an interim one, which ends on another date. */
  bill: SeenPage[] = [page],
): CutOut {
  const byPhone = ({ readers }: SeenRow) =>
    readers.some((one) => one === "paddle" || one === "tesseract");
  const rows = page.rows.map((row) =>
    byPhone(row) || isStraight(record)
      ? row
      : { ...row, top: null, bottom: null },
  );
  const { headings = [], stay = [] } = record.photo?.places ?? {};
  const height = median(
    [...rows, ...page.totals]
      .filter(hasPlace)
      .map(({ top, bottom }) => bottom - top),
  );
  const room = height / 3;
  const wider = ({ top, bottom }: Part): Part => ({
    top: top - room,
    bottom: bottom + room,
  });
  const whole = (around: string[], items: string[]): CutOut => ({
    want,
    ids,
    around,
    parts: null,
    items,
  });

  if (want === "dates") {
    const fields = stayFields(bill);
    const asked = fields.map((name) => namesOfDates[name]);
    const found = stay.filter(({ field }) =>
      fields.some((name) => name === field),
    );
    if (fields.every((name) => found.some(({ field }) => field === name)))
      return { ...whole([], asked), parts: joined(found.map(wider)) };
    // Where the phone read the page, the dates are at least known to belong at its top.
    return record.results.O3?.ok
      ? whole([], asked)
      : {
          ...whole([], asked),
          parts: joined([topQuarter, ...found.map(wider)]),
        };
  }

  if (want === "totals") {
    const wanted = page.totals.filter(({ id }) => ids.includes(id));
    const names = [
      ...new Set(
        wanted.map(({ name, of }) =>
          name === "subtotal" && of
            ? withoutFigures(`${of} subtotal`)
            : namesOfTotals[name],
        ),
      ),
    ];
    const all = page.totals.map(({ id }) => id);
    if (wanted.length < ids.length || !wanted.every(hasPlace))
      return whole(all, names.length ? names : [namesOfTotals.discount]);
    const lines = [...rows, ...page.totals].filter(hasPlace);
    const middles = lines
      .map(({ top, bottom }) => (top + bottom) / 2)
      .sort((a, b) => a - b);
    const line = Math.max(
      median(
        middles
          .slice(1)
          .map((at, i) => at - middles[i]!)
          .filter((gap) => gap > height / 2),
      ) || 0,
      1.2 * height,
    );
    // Above the first heading, row or total there can be details of the patient.
    const first = Math.min(...[...headings, ...lines].map(({ top }) => top));
    const part = {
      top: Math.max(
        first - room,
        Math.min(...wanted.map(({ top }) => top!)) - linesAround * line - room,
      ),
      bottom:
        Math.max(...wanted.map(({ bottom }) => bottom!)) +
        linesAround * line +
        room,
    };
    const isIn = (one: Placed) => {
      const middle = (one.top + one.bottom) / 2;
      return middle > part.top && middle < part.bottom;
    };
    return {
      want,
      ids,
      around: page.totals
        .filter((one) => hasPlace(one) && isIn(one))
        .map(({ id }) => id),
      parts: joined([part]),
      items: names,
    };
  }

  const at = rows.flatMap(({ id }, i) => (ids.includes(id) ? [i] : []));
  const names = at.map((i) =>
    // What the family typed stays on the phone.
    withoutFigures(rows[i]!.fixed?.was.text ?? nameOfRow(rows[i]!, items)),
  );
  if (!at.every((i) => hasPlace(rows[i]!)))
    return whole(
      rows.map(({ id }) => id),
      names,
    );
  const around: string[] = [];
  const parts: Part[] = [];
  for (const { from, to } of blocksOf(at, rows.length)) {
    let block = rows.slice(from, to + 1);
    // Nobody knows whether a row without a place at the edge is in the picture.
    while (!hasPlace(block[0]!)) block = block.slice(1);
    while (!hasPlace(block.at(-1)!)) block = block.slice(0, -1);
    const placed = block.filter(hasPlace);
    const part = wider({
      top: Math.min(...placed.map(({ top }) => top)),
      bottom: Math.max(...placed.map(({ bottom }) => bottom)),
    });
    around.push(...block.map(({ id }) => id));
    // The line with "Qty" and "Rate" that holds for these rows, so that AI knows the columns.
    const heading = headings.findLast(
      ({ bottom }) => bottom <= placed[0]!.bottom,
    );
    if (heading) parts.push(wider(heading));
    parts.push(part);
  }
  return { want, ids, around, parts: joined(parts), items: names };
}

/**
 * F5: the answer about these rows was cut off, so they are asked for in two halves. Null if there is only one row to
 * ask about, or if it is about totals or dates.
 */
export function halvesOf({
  want,
  ids,
}: Pick<Target, "want" | "ids">): [string[], string[]] | null {
  if (want !== "rows" || ids.length < 2) return null;
  const half = Math.ceil(ids.length / 2);
  return [ids.slice(0, half), ids.slice(half)];
}
