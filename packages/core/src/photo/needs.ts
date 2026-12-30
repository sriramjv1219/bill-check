import type { Finding } from "../checks/types";
import type { TotalName } from "../schema";
import { totalsOf } from "./money";
import type { Figure, SeenPage, SeenRow, SeenTotal } from "./types";
import { isReadTwice, isSeenTwice, isTrusted } from "./votes";

// What a point rests on, by the table "What must be trusted" of the design.

export type NeedName =
  | "text"
  | "from"
  | "to"
  | "qty"
  | "rate"
  | "mrp"
  | "discount"
  | "tax"
  | "amount"
  | "row"
  | "total"
  | "percent"
  | "stay";

export type Need = {
  name: NeedName;
  page: number;
  photo: boolean;
  isSure: boolean;
  row?: SeenRow;
  total?: SeenTotal;
};

/** Where to find the rows of a point: the id of a line in the bill that the checks see, by its place. */
export const rowOfLine = (pages: SeenPage[], id: string): SeenRow => {
  const [page, at] = id.split(".").map(Number);
  return pages[page! - 1]!.rows[at! - 1]!;
};

type Field = Exclude<NeedName, "row" | "total" | "percent" | "stay">;

/** The figures of the rows that a check compares or adds up. What a page does not print is not needed. */
const ofRows: Record<string, Field[]> = {
  "CAL-01": ["qty", "rate", "amount", "discount", "tax"],
  "RX-01": ["text", "rate", "mrp", "qty", "amount"],
  "CON-04": ["text", "rate", "mrp", "qty", "amount"],
  "RX-03": ["text", "rate", "qty"],
  "RM-02": ["text", "rate", "qty"],
  "DUP-01": ["text", "from", "to", "qty", "rate", "amount"],
  "LOS-03": ["text", "from", "to", "amount"],
  "LOS-01": ["text", "qty", "rate"],
  "ROOM-OVERLAP": ["text", "from", "to", "qty", "rate"],
  "DAILY-EXCESS": ["text", "qty", "rate"],
  UNEXPLAINED: ["text", "amount"],
};
const ofStay = ["LOS-01", "LOS-03", "ROOM-OVERLAP", "DAILY-EXCESS"];

const figureOf = (row: SeenRow, name: Field) =>
  name === "text" || name === "from" || name === "to"
    ? row[name]
    : row.figures[name];

function needOf(row: SeenRow, name: Field, checkId: string) {
  const figure = figureOf(row, name);
  // No reading has a date or a discount here, or it says that there is none, and no other reading differs.
  const isEmpty =
    !figure ||
    ((figure.value === null || figure.value === 0) &&
      figure.votes.every(({ value }) => value === null || value === 0));
  const isSure =
    checkId === "CAL-01" && name === "amount"
      ? // A total proves which amount was charged, and not that it was read right. So it never supports CAL-01.
        isReadTwice(figure)
      : isTrusted(figure);
  return isEmpty && !["qty", "rate", "mrp", "amount"].includes(name)
    ? []
    : figure
      ? [{ name, page: row.page, photo: isPhotoRow(row), isSure, row }]
      : [];
}

const isPhotoRow = ({ exact }: SeenRow) => !exact;

const seenNeed = (row: SeenRow): Need => ({
  name: "row",
  page: row.page,
  photo: isPhotoRow(row),
  // The family set it right, so it is a row.
  isSure: isSeenTwice(row) || !!row.fixed,
  row,
});

const totalNeed = (total: SeenTotal): Need => ({
  name: "total",
  page: total.page,
  photo: !total.exact,
  isSure: isTrusted(total.figure),
  total,
});

/** The date that counts: the first that is sure, otherwise the first that was seen. As toBill() has it. */
function stayNeeds(pages: SeenPage[], corrected: readonly string[]): Need[] {
  const pick = <T>(of: (page: SeenPage) => Figure<T>) => {
    const seen = pages.filter((page) => of(page).value !== null);
    return seen.find((page) => isTrusted(of(page))) ?? seen[0];
  };
  const isInterim = pages.some(({ billType }) => billType.value === "interim");
  const need = (name: string, of: (page: SeenPage) => Figure<unknown>) => {
    if (corrected.includes(name)) return [];
    const page = pick(of);
    return page
      ? [
          {
            name: "stay" as const,
            page: page.number,
            photo: page.photo,
            isSure: isTrusted(of(page)),
          },
        ]
      : [];
  };
  return [
    ...need("admitted", ({ admitted }) => admitted),
    ...(isInterim
      ? [
          ...need("billDate", ({ billDate }) => billDate),
          ...need("billType", ({ billType }) => billType),
        ]
      : need("discharged", ({ discharged }) => discharged)),
  ];
}

const amountNeeds = (rows: SeenRow[], checkId: string) =>
  rows.flatMap((row): Need[] => [
    seenNeed(row),
    ...needOf(row, "amount", checkId),
  ]);

/** Everything that a point about a total rests on. */
function totalNeeds(
  { checkId, key, cases }: Finding,
  pages: SeenPage[],
): Need[] {
  const all = pages.flatMap(({ totals }) => totals);
  const rows = pages.flatMap(({ rows }) => rows);
  const totals = totalsOf(pages);
  const of = (...names: TotalName[]) =>
    names.flatMap((name) => totals[name]?.of ?? []).map(totalNeed);
  const named = (name: SeenTotal["name"]) =>
    all.filter((one) => one.name === name).map(totalNeed);
  if (checkId === "CAL-02") {
    const section = key.slice("CAL-02 ".length).toLowerCase();
    const isOf = (name: string | null) => name?.toLowerCase() === section;
    return [
      ...all
        .filter((one) => one.name === "subtotal" && isOf(one.of))
        .map(totalNeed),
      ...amountNeeds(
        rows.filter((row) => isOf(row.section.value)),
        checkId,
      ),
    ];
  }
  if (checkId === "CAL-03")
    return [
      ...of("gross", "tax", "roundOff"),
      ...(cases[0]!.template === "totalOfSubtotals"
        ? named("subtotal")
        : amountNeeds(rows, checkId)),
    ];
  if (checkId === "CAL-04")
    return [
      ...of("gross", "discount"),
      ...pages.flatMap(({ number, photo, percent }): Need[] =>
        percent.value === null
          ? []
          : [
              {
                name: "percent",
                page: number,
                photo,
                isSure: isTrusted(percent),
              },
            ],
      ),
    ];
  if (checkId === "CAL-06") return [...of("credited"), ...named("receipt")];
  return key.endsWith("Balance")
    ? of("net", "credited", "balance")
    : of("gross", "discount", "tax", "roundOff", "net");
}

/** Everything that a point rests on. "corrected" are the stay dates that the family set right. */
export function needsOf(
  finding: Finding,
  pages: SeenPage[],
  corrected: readonly string[],
): Need[] {
  const { checkId, lineIds } = finding;
  if (!lineIds.length) return totalNeeds(finding, pages);
  return [
    ...lineIds.flatMap((id): Need[] => {
      const row = rowOfLine(pages, id);
      return [
        seenNeed(row),
        ...ofRows[checkId]!.flatMap((name) => needOf(row, name, checkId)),
      ];
    }),
    ...(ofStay.includes(checkId) ? stayNeeds(pages, corrected) : []),
  ];
}
