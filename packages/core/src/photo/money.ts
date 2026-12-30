import type { TotalName } from "../schema";
import { totalsOfBill, withoutZero } from "../bill-totals";
import { partsOf, settle } from "../device-reading/settle";
import { letters } from "./match-ai";
import { dueOf, groupsOf, paiseOf, sumOf, type Group } from "./groups";
import type { Money, SeenPage, SeenRow, SeenTotal } from "./types";
import { isReadByAi, isTrusted } from "./votes";

// The money rules, M0 to M4. A real error is carried into the next total of the bill, and a misread is not. If the next
// total only works with another figure, the figure was misread. If two things could explain a gap, nothing is changed.
// Nothing but these rules changes a figure, and only on photo pages.

/** "Adds up" allows one rupee here. */
const allowance = 100;
const fits = (a: number, b: number) => Math.abs(a - b) <= allowance;
/** A figure that is worked out is sure only if the sum is exact. The rupee can also hide a real difference. */
const isExact = (a: number, b: number) => a === b;

export type Change =
  | { do: "move"; ids: string[]; section: string; sure: boolean }
  | { do: "amount"; id: string; paise: number; sure: boolean }
  /** The amount waits for a look of AI. */
  | { do: "wait"; id: string }
  | { do: "remove"; id: string }
  | { do: "total"; ids: string[]; paise: number; sure: boolean };

/** A row that the family set right is never taken out. */
const canRemove = (row: SeenRow) => !row.exact && !row.fixed;
/** An amount goes with its quantity and rate. If the family set one of them right, the three are theirs. */
const canWorkOut = ({ exact, figures: { qty, rate, amount } }: SeenRow) =>
  !exact && [qty, rate, amount].every((one) => one?.trust !== "corrected");
const nameOf = ({ fixed, text }: SeenRow) =>
  letters(fixed?.text ?? text.value ?? "");

const areTrusted = (figures: (Money | undefined)[]) =>
  // F5 Q3: answered by the founder on 30 December 2026. A figure that is worked out from one that nobody can be sure of is not sure either.
  figures.every((figure) => !figure || isTrusted(figure));

const amountsOf = (rows: SeenRow[]) =>
  rows.map(({ figures }) => figures.amount as Money | undefined);

/** How much more the total is than the rows, or null if they cannot be compared. */
function gapOf(group: Group): number | null {
  const due = group.blocked ? null : dueOf(group);
  return due === null || !group.rows.length ? null : due - sumOf(group.rows);
}

/** The printed lines that the rows of a group have to come to. */
const aroundOf = ({ totals, between }: Group) => [totals[0]!, ...between];

const isOff = (group: Group) => !fits(gapOf(group) ?? 0, 0);

/**
 * M0, missed heading. A section has a subtotal and no rows, the section before it is too high by exactly that, and its
 * last rows add up to it: those rows belong to the empty section.
 */
export function m0(pages: SeenPage[]): Change[] {
  const groups = groupsOf(pages);
  const subtotals = pages
    .flatMap(({ totals }) => totals)
    .filter(({ name }) => name === "subtotal");
  const ways = subtotals.flatMap((empty, i): Change[] => {
    const paise = empty.figure.value;
    if (
      !empty.of ||
      !paise ||
      groups.some(({ section }) => section === empty.of)
    )
      return [];
    const before = subtotals
      .slice(0, i)
      .findLast(({ of }) => groups.some(({ section }) => section === of));
    const group = groups.find(({ section }) => section === before?.of);
    const gap = group ? gapOf(group) : null;
    if (!group || gap === null || !fits(-gap, paise)) return [];
    return group.rows.flatMap((_, from): Change[] => {
      const rows = group.rows.slice(from);
      return from > 0 &&
        fits(sumOf(rows), paise) &&
        rows.every(({ exact }) => !exact)
        ? [
            {
              do: "move",
              ids: rows.map(({ id }) => id),
              section: empty.of!,
              sure:
                isExact(-gap, paise) &&
                isExact(sumOf(rows), paise) &&
                areTrusted([
                  empty.figure,
                  group.totals[0]!.figure,
                  ...group.between.map(({ figure }) => figure),
                  ...amountsOf(group.rows),
                ]),
            },
          ]
        : [];
    });
  });
  // The same subtotal can be printed again in a summary. If one of the two is sure, the move is.
  const keyOf = (way: Change) => JSON.stringify({ ...way, sure: null });
  const isSure = (way: Change) => "sure" in way && way.sure;
  return onlyOne([
    ...new Map(
      ways
        .toSorted((a, b) => Number(isSure(a)) - Number(isSure(b)))
        .map((way) => [keyOf(way), way]),
    ).values(),
  ]);
}

/**
 * F5 Q4: answered by the founder on 30 December 2026. AI is asked before an amount is corrected. Until it has read the
 * amount, what was read stays and is doubtful: no point rests on it, nor on the sum of its group.
 */
const afterAi = (row: SeenRow, change: Change): Change =>
  "id" in change && change.id && !isReadByAi(row.figures.amount)
    ? { do: "wait", id: change.id }
    : change;

/** M1, wrong amount. A row adds up only if its amount changes by the gap of its group. */
export function m1(group: Group): Change[] {
  const gap = gapOf(group);
  if (gap === null || !isOff(group)) return [];
  return group.rows.flatMap((row): Change[] => {
    const { qty, rate, discount, tax } = row.figures;
    if (typeof qty?.value !== "number" || typeof rate?.value !== "number")
      return [];
    const due = Math.round((qty.value * rate.value) / 1000);
    const change = due - paiseOf(row)!;
    // Within a rupee the row adds up already, such as an amount that is printed rounded.
    if (fits(change, 0) || !fits(change, gap)) return [];
    // With a discount or tax of its own, a row is right although its amount is not quantity x rate.
    const isPlain = !discount?.value && !tax?.value && !row.leftOver;
    return [
      afterAi(row, {
        do: "amount",
        id: isPlain && canWorkOut(row) ? row.id : "",
        paise: due,
        sure:
          isExact(change, gap) &&
          areTrusted([
            qty as Money,
            rate as Money,
            ...aroundOf(group).map(({ figure }) => figure),
            ...amountsOf(group.rows.filter((one) => one !== row)),
          ]),
      }),
    ];
  });
}

/** Two rows that say the same, one below the other. Two different printed numbers are two printed rows. */
function isAgain(row: SeenRow, above: SeenRow | undefined) {
  if (!above) return false;
  const same = (["qty", "rate", "amount", "mrp"] as const).every(
    (name) => row.figures[name]?.value === above.figures[name]?.value,
  );
  return (
    same &&
    nameOf(row) === nameOf(above) &&
    row.from.value === above.from.value &&
    row.to.value === above.to.value &&
    (row.serial === null ||
      above.serial === null ||
      row.serial === above.serial)
  );
}

/**
 * M2, row read twice. A row is identical to the one above, and without it the group adds up. A bill can charge the same
 * twice, and nothing marks a doubt about a row that is gone. So everything else in the group has to be sure.
 */
export function m2(group: Group): Change[] {
  const gap = gapOf(group);
  if (gap === null || !isOff(group)) return [];
  return group.rows.flatMap((row, i): Change[] => {
    if (!isAgain(row, group.rows[i - 1]) || !fits(gap, -paiseOf(row)!))
      return [];
    const isSure =
      isExact(gap, -paiseOf(row)!) &&
      areTrusted([
        ...aroundOf(group).map(({ figure }) => figure),
        ...amountsOf(group.rows.filter((one) => one !== row)),
      ]);
    return [{ do: "remove", id: isSure && canRemove(row) ? row.id : "" }];
  });
}

type Bill = { groups: Group[]; rows: SeenRow[]; totals: BillTotals };

/** Every row stands under a subtotal of its own, so the subtotals come to the gross total. */
const areAllCovered = ({ groups, rows }: Bill) =>
  groups.length > 0 &&
  groups.every(
    ({ section, totals }) => section !== null && totals.length > 0,
  ) &&
  groups.reduce((sum, group) => sum + group.rows.length, 0) === rows.length;

const printedOf = (group: Group) => group.totals[0]!.figure.value!;

const sumOfSubtotals = (bill: Bill) =>
  areAllCovered(bill)
    ? bill.groups.reduce((sum, group) => sum + printedOf(group), 0)
    : null;

/** M3, wrong subtotal. It does not match its rows, and the gross total works if it did. */
export function m3(bill: Bill, group: Group): Change[] {
  const { gross } = bill.totals;
  const listed = sumOfSubtotals(bill);
  if (
    !gross ||
    listed === null ||
    !isOff(group) ||
    group.between.length > 0 ||
    fits(listed, gross.value)
  )
    return [];
  const rows = sumOf(group.rows);
  if (!fits(listed - printedOf(group) + rows, gross.value)) return [];
  return [
    {
      do: "total",
      ids: idsOf(group.totals),
      paise: rows,
      sure:
        isExact(listed - printedOf(group) + rows, gross.value) &&
        areTrusted([
          ...figuresOf(gross),
          ...amountsOf(group.rows),
          ...bill.groups
            .filter((one) => one !== group)
            .map(({ totals }) => totals[0]!.figure),
        ]),
    },
  ];
}

/** A total of the bill, and the printed lines it is made of. Several discounts are one total. */
type BillTotal = { value: number; of: SeenTotal[] };
type BillTotals = Partial<Record<TotalName, BillTotal>>;

const figuresOf = ({ of }: BillTotal) => of.map(({ figure }) => figure);

/** One figure of a bill that is made of several printed lines cannot be put right. */
const idsOf = (of: SeenTotal[]) =>
  of.some(({ exact }) => exact) ? [""] : of.map(({ id }) => id);

/** The totals of the bill, each with where it is printed. */
export function totalsOf(pages: SeenPage[]): BillTotals {
  const isCharged = pages.some(({ rows }) => rows.some(paiseOf));
  return totalsOfBill<BillTotal>(
    pages.map(({ rows, totals }) => {
      const found = totals.flatMap(({ name, part, figure, ...one }) =>
        name === "subtotal" || name === "receipt" || figure.value === null
          ? []
          : [
              {
                name,
                ...(part && { part }),
                value: {
                  value: figure.value,
                  of: [{ name, figure, ...(part && { part }), ...one }],
                },
              },
            ],
      );
      const page = { lines: rows, ...onPage(found) };
      return isCharged ? withoutZero(page) : page;
    }),
    sums,
  );
}

/** What has to be paid after discount, tax and round-off. */
function netOf(
  { discount, tax, roundOff }: BillTotals,
  gross: number,
  sign: 1 | -1 = 1,
) {
  return (
    gross -
    Math.abs(discount?.value ?? 0) +
    Math.abs(tax?.value ?? 0) +
    sign * (roundOff?.value ?? 0)
  );
}

/** Whether the final figures of the bill work in any way that a bill can print them. */
const works = (totals: BillTotals, gross: number, net: number) =>
  ([1, -1] as const).some((sign) =>
    [
      netOf(totals, gross, sign),
      netOf({ ...totals, tax: undefined }, gross, sign),
      netOf({ ...totals, discount: undefined }, gross, sign),
    ].some((way) => fits(way, net)),
  );

const used = (totals: BillTotals, names: TotalName[]) =>
  names.flatMap((name) => (totals[name] ? figuresOf(totals[name]) : []));

/** M4a, wrong gross. The subtotals do not come to it, but they do come to the amount to pay. */
export function m4a(bill: Bill): Change[] {
  const { gross, net } = bill.totals;
  const listed = sumOfSubtotals(bill);
  if (!gross || !net || listed === null || fits(listed, gross.value)) return [];
  // The total can be printed right although the subtotals do not come to it, such as before a discount.
  if (works(bill.totals, gross.value, net.value)) return [];
  if (!fits(netOf(bill.totals, listed), net.value)) return [];
  return [
    {
      do: "total",
      ids: idsOf(gross.of),
      paise: listed,
      sure:
        isExact(netOf(bill.totals, listed), net.value) &&
        areTrusted([
          ...used(bill.totals, ["discount", "tax", "roundOff", "net"]),
          ...bill.groups.map(({ totals }) => totals[0]!.figure),
        ]),
    },
  ];
}

/** M4b, wrong discount. The amount to pay does not follow, and the stated percentage of the gross fills the gap. */
export function m4b({ totals }: Bill, percent: SeenPage["percent"]): Change[] {
  const { gross, discount, net } = totals;
  const stated = Number(percent.value?.replace("%", "") || NaN);
  if (!gross || !discount || !net || !(stated > 0)) return [];
  if (works(totals, gross.value, net.value)) return [];
  const due =
    netOf({ ...totals, discount: undefined }, gross.value) - net.value;
  if (!fits(due, (gross.value * stated) / 100)) return [];
  return [
    {
      do: "total",
      ids: discount.of.length === 1 ? idsOf(discount.of) : [""],
      paise: Math.sign(discount.value) * due || due,
      sure:
        isTrusted(percent) &&
        areTrusted(used(totals, ["gross", "tax", "roundOff", "net"])),
    },
  ];
}

/** M4c, wrong net. It does not follow from the figures above it, but what does, less the advance, is the balance. */
export function m4c({ totals }: Bill): Change[] {
  const { gross, net, credited, balance } = totals;
  if (!gross || !net || !credited || !balance) return [];
  if (works(totals, gross.value, net.value)) return [];
  const due = netOf(totals, gross.value);
  if (!fits(due - Math.abs(credited.value), balance.value)) return [];
  return [
    {
      do: "total",
      ids: idsOf(net.of),
      paise: due,
      sure:
        isExact(due - Math.abs(credited.value), balance.value) &&
        areTrusted(
          used(totals, [
            "gross",
            "discount",
            "tax",
            "roundOff",
            "credited",
            "balance",
          ]),
        ),
    },
  ];
}

/** M4d, wrong advance. The balance does not follow, but it does with the sum of all printed receipts. */
export function m4d({ totals }: Bill, receipts: SeenTotal[]): Change[] {
  const { net, credited, balance } = totals;
  if (!net || !credited || !balance || !receipts.length) return [];
  if (fits(net.value - Math.abs(credited.value), balance.value)) return [];
  const paid = receipts.reduce(
    (sum, { figure }) => sum + (figure.value ?? NaN),
    0,
  );
  if (!fits(net.value - paid, balance.value)) return [];
  return [
    {
      do: "total",
      ids: idsOf(credited.of),
      paise: Math.sign(credited.value) * paid || paid,
      sure:
        isExact(net.value - paid, balance.value) &&
        areTrusted([
          ...used(totals, ["net", "balance"]),
          ...receipts.map(({ figure }) => figure),
        ]),
    },
  ];
}

/** The one change, or none if there are several ways, or if it is about a figure that nothing may change. */
function onlyOne(ways: Change[]): Change[] {
  const [way] = ways;
  const ids = way && ("ids" in way ? way.ids : [way.id]);
  return ways.length === 1 && !ids!.includes("") ? [way!] : [];
}

/** All money rules, in their order. Each works on what the one before it left. */
export function followMoney(pages: SeenPage[]): SeenPage[] {
  const moved = m0(pages).reduce(apply, pages);
  const billOf = (now: SeenPage[]): Bill => ({
    groups: groupsOf(now),
    rows: now.flatMap(({ rows }) => rows),
    totals: totalsOf(now),
  });
  const before = billOf(moved);
  const subtotals = before.groups.flatMap((group) => m3(before, group));
  const inRows = before.groups.flatMap((group) =>
    // A gap that a row and the subtotal could both explain is left as it is.
    onlyOne([...m1(group), ...m2(group), ...m3(before, group)]),
  );
  const settled = inRows
    .filter((change) => change.do !== "total" || subtotals.length === 1)
    .reduce(apply, moved);
  const bill = billOf(settled);
  const totals = settled.flatMap((page) => page.totals);
  const percents = settled.flatMap(({ percent }) =>
    percent.value === null ? [] : [percent],
  );
  const [percent] = percents;
  const inNet = m4c(bill);
  const [amountToPay, advance] = [
    onlyOne([
      ...m4a(bill),
      ...(percent && new Set(percents.map(({ value }) => value)).size === 1
        ? m4b(bill, percent)
        : []),
      ...inNet,
    ]),
    onlyOne([
      ...m4d(
        bill,
        totals.filter(({ name }) => name === "receipt"),
      ),
      ...inNet,
    ]),
  ];
  // M4c is an answer to both questions. If only one of them takes it, something else could explain the other.
  const isBoth = ([way]: Change[]) => !!way && way === inNet[0];
  const chosen =
    isBoth(amountToPay) && isBoth(advance)
      ? amountToPay
      : [...amountToPay, ...advance].filter((way) => way !== inNet[0]);
  return chosen.reduce(apply, settled);
}

const worked = (figure: Money, paise: number, sure: boolean): Money => ({
  ...figure,
  value: paise,
  trust: sure
    ? "adds_up"
    : figure.trust === "disputed"
      ? "disputed"
      : "read_once",
  proof: "money",
  readAs: figure.value,
});

/** The value is as it was read. Only the trust is gone. */
const waiting = (figure: Money): Money => ({
  ...figure,
  trust: figure.trust === "disputed" ? "disputed" : "read_once",
  waits: true,
});

function apply(pages: SeenPage[], change: Change): SeenPage[] {
  return pages.map((page) => {
    if (change.do === "remove") {
      const at = page.rows.findIndex(({ id }) => id === change.id);
      if (at < 0) return page;
      const above = page.rows[at - 1]?.id ?? null;
      const gaps = page.gaps.map((gap) =>
        gap.after === change.id ? { ...gap, after: above } : gap,
      );
      const rows = page.rows.toSpliced(at, 1);
      return { ...page, rows, gaps, removed: [...page.removed, above] };
    }
    if (change.do === "total")
      return {
        ...page,
        totals: page.totals.map((total) =>
          change.ids.includes(total.id)
            ? {
                ...total,
                figure: worked(total.figure, change.paise, change.sure),
              }
            : total,
        ),
      };
    return {
      ...page,
      rows: page.rows.map((row): SeenRow => {
        if (change.do === "move")
          return change.ids.includes(row.id)
            ? {
                ...row,
                section: {
                  ...row.section,
                  value: change.section,
                  trust: change.sure ? "adds_up" : "read_once",
                  proof: "money",
                  readAs: row.section.value,
                },
              }
            : row;
        const { amount } = row.figures;
        return row.id === change.id && amount
          ? {
              ...row,
              figures: {
                ...row.figures,
                amount:
                  change.do === "wait"
                    ? waiting(amount as Money)
                    : worked(amount as Money, change.paise, change.sure),
              },
            }
          : row;
      }),
    };
  });
}

type FoundTotal = { name: TotalName; part?: string; value: BillTotal };

const sums = {
  add: (a: BillTotal, b: BillTotal): BillTotal => ({
    value: a.value + b.value,
    of: [...a.of, ...b.of],
  }),
  paiseOf: ({ value }: BillTotal) => value,
};

const onPage = (found: FoundTotal[]) => ({
  totals: settle(found, sums),
  parts: partsOf(found),
});
