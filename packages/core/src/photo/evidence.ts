import type { Target } from "../device-reading/ladder";
import type { Doubts, LookTarget, PageRecord } from "../reading";
import { dueOf, groupsOf, isLacking, sumOf } from "./groups";
import type { Need } from "./needs";
import { pageFor, stayFields } from "./stay";
import type { Figure, SeenPage, SeenRow } from "./types";
import { isTrusted } from "./votes";

// What is still doubtful, and has to be looked at once more. A doubtful figure that no check needs starts nothing.
// F5 Q13: answered by the founder on 30 December 2026. The targets are also what a family sees counted: the rows, the totals, and the stay dates as one.

export type Evidence = {
  /** For each page that the phone read. nextReading decides what becomes of them. */
  pages: Map<number, Doubts>;
  /**
   * For the pages that AI read whole, for amounts to confirm, and for those that began to wait for AI after the cut-out
   * of their page. That is for nextStep.
   */
  doubtful: LookTarget[];
  toConfirm: LookTarget[];
  /** Every row, total and pair of dates that is doubtful now, also what was asked about already. */
  unsettled: ReadonlySet<string>;
};

/** The stay dates are asked about as one thing. */
export const stay = "stay";

const three = ["qty", "rate", "amount"] as const;

const hasDoubt = (row: SeenRow) =>
  three.some((name) => row.figures[name] && !isTrusted(row.figures[name]));

/** An MRP on which the readings do not agree, and one of them would make a point. */
function hasDoubtfulMrp({ figures: { mrp, rate } }: SeenRow): boolean {
  if (!mrp || isTrusted(mrp)) return false;
  const numbers = (figure: Figure<number | string> | undefined) =>
    (figure?.votes ?? []).flatMap(({ value }) =>
      typeof value === "number" ? [value] : [],
    );
  const rates = isTrusted(rate) ? [Number(rate!.value)] : numbers(rate);
  return numbers(mrp).some((one) => rates.some((rate) => one <= rate));
}

type StayDates = { from: string | null; to: string | null };

/** A date on which the readings do not agree, and that a check would act on. */
function hasDoubtfulDate(
  row: SeenRow,
  others: SeenRow[],
  dates: StayDates,
  hasDates: boolean,
): boolean {
  return [row.from, row.to].some((figure) => {
    if (isTrusted(figure)) return false;
    const seen = figure.votes.flatMap(({ value }) => value ?? []);
    // On a page that prints dates, somebody should have seen one.
    if (!seen.length) return hasDates && figure === row.from;
    const isOutside = seen.some(
      (date) =>
        (dates.from && date < dates.from) || (dates.to && date > dates.to),
    );
    const isRepeat = others.some(
      (other) =>
        other !== row &&
        other.text.value === row.text.value &&
        other.figures.rate?.value === row.figures.rate?.value &&
        seen.some((date) =>
          other.from.votes.some(({ value }) => value === date),
        ),
    );
    return isOutside || isRepeat;
  });
}

/** The photo page on which the stay dates have to be read once more, or null. */
function pageOfStay(
  pages: SeenPage[],
  corrected: readonly string[],
  isNeeded: boolean,
): number | null {
  // Nothing on the bill has a date, and no possible point is about the days of the stay.
  if (
    !isNeeded &&
    !pages.some(({ rows }) => rows.some(({ from }) => from.value))
  )
    return null;
  const first = pages.find(({ photo }) => photo)?.number ?? null;
  for (const name of stayFields(pages)) {
    if (corrected.includes(name)) continue;
    const page = pageFor(pages, (page) => page[name]);
    if (!page) return pages[0]!.photo ? first : null;
    if (!isTrusted(page[name])) return page.number;
  }
  return null;
}

const whyOf = {
  rows: "rows_disagree",
  totals: "total_doubtful",
  dates: "dates_doubtful",
} as const;

/** In the order in which they are asked. */
function targets(
  rows: Iterable<string>,
  totals: Iterable<string>,
  hasStay: boolean,
): Target[] {
  const all = {
    rows: [...rows],
    totals: [...totals],
    dates: hasStay ? [stay] : [],
  };
  return (["rows", "totals", "dates"] as const).flatMap((want) =>
    all[want].length ? [{ want, why: whyOf[want], ids: all[want] }] : [],
  );
}

/** "needs" is what the possible points rest on that could not be confirmed. */
export function doubtsOf(
  records: PageRecord[],
  pages: SeenPage[],
  needs: Need[],
  corrected: readonly string[],
): Omit<Evidence, "toConfirm"> {
  const unsure = needs.filter(({ isSure, photo }) => photo && !isSure);
  const rowsNeeded = new Set(unsure.flatMap(({ row }) => row?.id ?? []));
  /** What does not make a row doubtful by itself, and does if a possible point rests on it. */
  const others = new Set(
    unsure.flatMap(({ row, name }) =>
      row && ["text", "discount", "tax"].includes(name) ? [row.id] : [],
    ),
  );
  const stayPage = pageOfStay(
    pages,
    corrected,
    unsure.some(({ name }) => name === "stay"),
  );
  const all = pages.flatMap(({ rows }) => rows);
  const [begin, end] = stayFields(pages).map(
    (name) => pageFor(pages, (page) => page[name])?.[name].value ?? null,
  );
  const dates = { from: begin!, to: end! };
  const groups = groupsOf(pages);
  const offRows = new Set(
    groups
      .filter((group) => {
        const due = group.blocked ? null : dueOf(group);
        return due !== null && due !== sumOf(group.rows);
      })
      .flatMap(({ rows }) => rows.filter(hasDoubt).map(({ id }) => id)),
  );
  const lacking = new Set(
    groups.flatMap(({ rows, totals }) =>
      totals.length ? rows.filter(isLacking).map(({ id }) => id) : [],
    ),
  );
  const totalsOn = (page: SeenPage) => {
    const own = unsure.filter((need) => need.page === page.number);
    const discount = page.totals.find(({ name }) => name === "discount");
    return new Set(
      own.flatMap(({ total, name }) =>
        total
          ? [total.id]
          : name === "percent"
            ? [discount?.id ?? `${page.number}.percent`]
            : [],
      ),
    );
  };

  const unsettled = new Set<string>();
  const found: Omit<Evidence, "toConfirm"> = {
    pages: new Map(),
    doubtful: [],
    unsettled,
  };
  for (const [i, page] of pages.entries()) {
    const { results, crops = [] } = records[i]!;
    if (!page.photo) continue;
    const hasStay = stayPage === page.number;
    if (results.O3?.ok) {
      const rows = page.rows.filter(
        ({ id }) => rowsNeeded.has(id) || offRows.has(id) || lacking.has(id),
      );
      for (const { id } of rows) unsettled.add(id);
      for (const id of totalsOn(page)) unsettled.add(id);
      if (hasStay) unsettled.add(stay);
      found.doubtful.push(
        ...targets(
          rows.map(({ id }) => id),
          totalsOn(page),
          hasStay,
        ).map((target) => ({ ...target, page: page.number })),
      );
      continue;
    }
    if (!results.O1?.ok) continue;
    const hasDates = page.rows.some(({ from }) => from.value !== null);
    const rows = page.rows.filter(
      (row) =>
        hasDoubt(row) ||
        row.leftOver ||
        others.has(row.id) ||
        hasDoubtfulMrp(row) ||
        hasDoubtfulDate(row, all, dates, hasDates),
    );
    for (const { id } of rows) unsettled.add(id);
    for (const id of totalsOn(page)) unsettled.add(id);
    if (hasStay) unsettled.add(stay);
    // There is one cut-out for each kind. Only the second half of one that was cut off can still be to come.
    const isOpen = (want: Target["want"]) => {
      const sent = crops.filter((crop) => crop.want === want);
      return (id: string): boolean =>
        !sent.length ||
        (sent.some(({ left }) => left?.includes(id)) &&
          !sent.some(({ ids }) => ids.includes(id)));
    };
    found.pages.set(page.number, {
      rows: page.rows.length,
      doubtful: rows.length,
      targets: targets(
        rows.map(({ id }) => id).filter(isOpen("rows")),
        [...totalsOn(page)].filter(isOpen("totals")),
        hasStay && isOpen("dates")(stay),
      ),
    });
    // An amount can begin to wait for AI when another figure of its group is settled. The cut-out of the rows is used up
    // by then, so it gets a look of its own.
    const late = rows
      .filter(({ figures: { amount } }) => amount?.waits && !isTrusted(amount))
      .map(({ id }) => id)
      .filter((id) => !isOpen("rows")(id));
    found.doubtful.push(
      ...targets(late, [], false).map((target) => ({
        ...target,
        page: page.number,
      })),
    );
  }
  return found;
}
