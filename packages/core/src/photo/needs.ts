import type { Category } from "../categories";
import { nameOf, returnedOn } from "../checks/shared";
import { isCharged, isRoom } from "../checks/stay";
import type { CheckBill, CheckLine, Finding } from "../checks/types";
import type { TotalName } from "../schema";
import { alike } from "../device-reading/columns";
import { sameNumber } from "./drafts";
import { totalsOf } from "./money";
import { billTypeOf, pageFor, stayFields, type StayField } from "./stay";
import type { Figure, SeenPage, SeenRow, SeenTotal } from "./types";
import { isReadTwice, isSeenEmpty, isSeenTwice, isTrusted } from "./votes";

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
  "RX-03": ["text", "rate", "mrp", "qty", "amount"],
  "RM-02": ["text", "rate", "qty"],
  "DUP-01": ["text", "from", "to", "qty", "rate", "mrp", "amount"],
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
  // What a PDF does not say is known not to be there.
  const isSure =
    row.exact ||
    (checkId === "CAL-01" && name === "amount"
      ? // A total proves which amount was charged, and not that it was read right. So it never supports CAL-01.
        isReadTwice(figure)
      : isTrusted(figure));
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

/**
 * AI can give one row twice, and find it again when it is asked. So a charge that is there twice needs a reader of the
 * phone that saw both rows, where the phone read any row of the page.
 */
const isOnlyOfAi = ({ lackedBy }: SeenRow, { rows }: SeenPage) =>
  rows.some(({ readers }) => readers.some((one) => !one.startsWith("ai"))) &&
  (["paddle", "tesseract"] as const).every((reader) =>
    lackedBy.includes(reader),
  );

const totalNeed = (total: SeenTotal): Need => ({
  name: "total",
  page: total.page,
  photo: !total.exact,
  isSure: isTrusted(total.figure),
  total,
});

function stayNeeds(pages: SeenPage[], corrected: readonly string[]): Need[] {
  const need = (
    name: StayField | "billType",
    of: (page: SeenPage) => Figure<unknown> = (page) => page[name],
  ): Need[] => {
    const page = corrected.includes(name) ? undefined : pageFor(pages, of);
    return page
      ? [
          {
            name: "stay",
            page: page.number,
            photo: page.photo,
            isSure: isTrusted(of(page)),
          },
        ]
      : [];
  };
  return [
    ...stayFields(pages).flatMap((name) => need(name)),
    ...(billTypeOf(pages) === "interim" ? need("billType") : []),
  ];
}

/**
 * A discount or tax on the line itself. A total can have it in it, so it says what the total may come to. In a column
 * that is printed, one that nobody read is not known to be nothing.
 */
const lessNeed = (row: SeenRow, name: "discount" | "tax"): Need[] => {
  const figure = row.figures[name];
  return figure
    ? [
        {
          name,
          page: row.page,
          photo: isPhotoRow(row),
          isSure: row.exact || isTrusted(figure),
          row,
        },
      ]
    : [];
};

const amountNeeds = (rows: SeenRow[], checkId: string) =>
  rows.flatMap((row): Need[] => [
    seenNeed(row),
    ...needOf(row, "amount", checkId),
    ...extraNeeds(row, checkId),
  ]);

/** A percentage, or a small bare figure that can be one, says nothing without the amount that it is of. */
const canBePercent = (figure: Figure<number | string> | undefined) =>
  !!figure &&
  [figure.value, ...figure.votes.map(({ value }) => value)].some(
    (value) =>
      typeof value === "string" ||
      (!!value && Math.abs(Number(value)) <= mostPercent),
  );
/** 30.00, as in lessOf(). */
const mostPercent = 3000;

const taxNeeds = (row: SeenRow, checkId: string): Need[] => [
  ...lessNeed(row, "tax"),
  ...(canBePercent(row.figures.tax) ? needOf(row, "amount", checkId) : []),
];

/** What a total can come to beside the amounts themselves. */
const extraNeeds = (row: SeenRow, checkId: string): Need[] => [
  ...taxNeeds(row, checkId),
  ...lessNeed(row, "discount"),
  // Quantity x rate is what a line with a discount came to before it.
  ...(row.figures.discount?.value
    ? [...needOf(row, "qty", checkId), ...needOf(row, "rate", checkId)]
    : []),
];

/** Where lines are printed with their tax, one that nobody read can have some too, and so can a page. */
function unreadTaxNeeds(pages: SeenPage[], bill: CheckBill): Need[] {
  if (!pages.some(({ rows }) => rows.some(({ figures }) => figures.tax)))
    return [];
  const places = [...bill.gapPages, ...bill.unreadRows.map(({ page }) => page)];
  return [...new Set(places)].map((page) => ({
    name: "row",
    page,
    photo: pages[page - 1]!.photo,
    isSure: false,
  }));
}

/** The totals of the bill that a point about one of them compares. */
export function totalsBehind({
  checkId,
  key,
}: Pick<Finding, "checkId" | "key">): TotalName[] {
  if (checkId === "CAL-03") return ["gross", "tax", "roundOff"];
  if (checkId === "CAL-04") return ["gross", "discount"];
  if (checkId === "CAL-06") return ["credited"];
  if (checkId !== "CAL-07") return [];
  return key.endsWith("Balance")
    ? ["net", "credited", "balance"]
    : ["gross", "discount", "tax", "roundOff", "net"];
}

/** Two receipts that can be one on paper, printed or photographed twice. CAL-06 compares their numbers as they are. */
function canBeOneReceipt(one: SeenTotal, other: SeenTotal): boolean {
  if (one.exact && other.exact) return false;
  const numbersOf = ({ of, alsoOf }: SeenTotal) =>
    [of, alsoOf].flatMap((text) => sameNumber(text ?? "") || []);
  const [a, b] = [numbersOf(one), numbersOf(other)];
  // RO121 and R0121 are one number.
  if (a.some((number) => b.includes(number))) return true;
  const isAmount =
    Math.abs(one.figure.value ?? 0) === Math.abs(other.figure.value ?? 0);
  const isUnclear = (numbers: string[]) => new Set(numbers).size !== 1;
  // A date that only one reader has says nothing.
  const isOtherDay =
    [one, other].every(({ exact, dateTwice }) => exact || dateTwice) &&
    !!one.date &&
    !!other.date &&
    one.date !== other.date;
  return isAmount && !isOtherDay && (isUnclear(a) || isUnclear(b));
}

function receiptNeeds(all: SeenTotal[]): Need[] {
  const receipts = all.filter(({ name }) => name === "receipt");
  return receipts.map((one) => {
    const need = totalNeed(one);
    const hasTwin = receipts.some(
      (other) => other !== one && canBeOneReceipt(one, other),
    );
    return { ...need, isSure: need.isSure && !hasTwin };
  });
}

/** Everything that a point about a total rests on. */
function totalNeeds(
  finding: Finding,
  pages: SeenPage[],
  bill: CheckBill,
): Need[] {
  const { checkId, key, cases } = finding;
  const all = pages.flatMap(({ totals }) => totals);
  const rows = pages.flatMap(({ rows }) => rows);
  const totals = totalsOf(pages);
  const own = totalsBehind(finding)
    .flatMap((name) => totals[name]?.of ?? [])
    .map(totalNeed);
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
      ...own,
      ...(cases[0]!.template === "totalOfSubtotals"
        ? [
            ...named("subtotal"),
            ...rows.flatMap((row) => extraNeeds(row, checkId)),
          ]
        : amountNeeds(rows, checkId)),
    ];
  if (checkId === "CAL-04")
    return [
      ...own,
      // The discount can be of the amounts before tax.
      ...rows.flatMap((row) => [
        ...needOf(row, "amount", checkId),
        ...lessNeed(row, "tax"),
      ]),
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
  if (checkId === "CAL-06") return [...own, ...receiptNeeds(all)];
  return key.endsWith("Balance")
    ? own
    : [
        ...own,
        ...rows.flatMap((row) => taxNeeds(row, checkId)),
        ...unreadTaxNeeds(pages, bill),
      ];
}

/** Checks about one row, or about two rooms that are both named. What was given back does not end them. */
/** So alike are two readings of one name. */
const likelySame = 0.7;

/** The names that any reading has for a row. */
const namesOf = ({ text }: SeenRow) =>
  [text.value, ...text.votes.map(({ value }) => value)].flatMap((name) =>
    name ? [name] : [],
  );

/** Any reading has the same name, or one so alike where the name is not sure: both readers can have a letter wrong. */
const canBeNamed = (row: SeenRow, one: SeenRow) =>
  namesOf(row).some((name) =>
    namesOf(one).some((other) => {
      const [a, b] = [nameOf({ text: name }), nameOf({ text: other })];
      return a === b || (!isTrusted(row.text) && alike(a, b) >= likelySame);
    }),
  );

/**
 * Rows on which any reading has an amount or a quantity below zero, and any reading a name like that of the point, if
 * the row is not clear. If it was given back, there is nothing to ask. One reader can have the name right, and another
 * the sign. What is clear, the check itself has seen. Only quantity x rate counts whatever was given back.
 */
function returnNeeds({ checkId, lineIds }: Finding, pages: SeenPage[]): Need[] {
  if (checkId === "CAL-01") return [];
  const own = lineIds.map((id) => rowOfLine(pages, id));
  const lineOf = (text: string, amountPaise: number | null) =>
    ({ text, amountPaise }) as CheckLine;
  const isSameName = (row: SeenRow, one: SeenRow) => {
    const returned = returnedOn(namesOf(row).map((text) => lineOf(text, -1)));
    return (
      namesOf(one).some((name) => returned(lineOf(name, null))) ||
      canBeNamed(row, one)
    );
  };
  return pages
    .flatMap(({ rows }) => rows)
    .filter(
      (row) =>
        !own.includes(row) &&
        !row.exact &&
        (["qty", "amount"] as const).some((name) =>
          row.figures[name]?.votes.some(({ value }) => Number(value) < 0),
        ) &&
        !(
          isTrusted(row.text) &&
          isTrusted(row.figures.amount) &&
          row.figures.amount?.value !== null
        ) &&
        own.some((one) => isSameName(row, one)),
    )
    .map((row) => ({
      name: isTrusted(row.figures.amount) ? "text" : "amount",
      page: row.page,
      photo: true,
      isSure: false,
      row,
    }));
}

/** The rate of every row of the medicine: one at a third of the others is another pack, and then none is compared. */
function medicineNeeds(
  { checkId, lineIds }: Finding,
  pages: SeenPage[],
): Need[] {
  if (checkId !== "RX-03") return [];
  const own = lineIds.map((id) => rowOfLine(pages, id));
  const isOtherBatch = ({ figures: { mrp } }: SeenRow) =>
    isTrusted(mrp) &&
    isTrusted(own[0]!.figures.mrp) &&
    mrp?.value !== own[0]!.figures.mrp?.value;
  return pages
    .flatMap(({ rows }) => rows)
    .filter(
      (row) =>
        !own.includes(row) &&
        !isOtherBatch(row) &&
        own.some((one) => canBeNamed(row, one)),
    )
    .flatMap((row) => needOf(row, "rate", checkId));
}

const ofRooms: Record<string, Field[]> = {
  "LOS-01": ["text", "qty", "rate"],
  "ROOM-OVERLAP": ["text", "from", "to", "qty", "rate"],
  // How often the patient moved says how many days can be charged twice.
  "DAILY-EXCESS": ["text", "rate"],
};

/** The other rooms of the bill, and for moves between them also the places where one can stand that nobody read. */
function roomNeeds(
  { checkId, lineIds }: Finding,
  pages: SeenPage[],
  { lines }: CheckBill,
): Need[] {
  const fields = ofRooms[checkId];
  // Moves between rooms count only where the charge stands on several rows.
  if (!fields || (checkId === "DAILY-EXCESS" && lineIds.length < 2)) return [];
  return [
    ...lines
      .filter(
        (line) => !lineIds.includes(line.id) && isRoom(line) && isCharged(line),
      )
      .map(({ id }) => rowOfLine(pages, id))
      .flatMap((row) => [
        seenNeed(row),
        ...fields.flatMap((name) => needOf(row, name, checkId)),
      ]),
    ...(checkId === "DAILY-EXCESS"
      ? pages
          .filter(
            ({ photo, gaps, rows }) => photo && (gaps.length || !rows.length),
          )
          .map(({ number }): Need => ({
            name: "row",
            page: number,
            photo: true,
            isSure: false,
          }))
      : []),
  ];
}

/** Things that are sold with an MRP on them. */
const withMrp: readonly Category[] = ["medicines", "consumables", "implants"];

/**
 * A blood test or a dressing has no MRP. Where nobody read one either, there is nothing to be sure of. On other things
 * the phone can have missed it, until AI looked too.
 */
const isWithoutMrp = (
  { figures: { mrp } }: SeenRow,
  id: string,
  { lines }: CheckBill,
) =>
  !!mrp?.votes.every(({ value }) => value === null) &&
  (isSeenEmpty(mrp.votes) ||
    !lines.some((line) => line.id === id && withMrp.includes(line.category)));

/** Everything that a point rests on. "corrected" are the stay dates that the family set right. */
export function needsOf(
  finding: Finding,
  pages: SeenPage[],
  corrected: readonly string[],
  /** The bill that the checks saw. */
  bill: CheckBill,
): Need[] {
  const { checkId, lineIds } = finding;
  if (!lineIds.length) return totalNeeds(finding, pages, bill);
  return [
    ...lineIds.flatMap((id): Need[] => {
      const row = rowOfLine(pages, id);
      const seen = seenNeed(row);
      return [
        checkId === "DUP-01" &&
        isOnlyOfAi(row, pages[row.page - 1]!) &&
        !row.fixed
          ? { ...seen, isSure: false }
          : seen,
        ...ofRows[checkId]!.filter(
          (name) => name !== "mrp" || !isWithoutMrp(row, id, bill),
        ).flatMap((name) => needOf(row, name, checkId)),
      ];
    }),
    ...roomNeeds(finding, pages, bill),
    ...returnNeeds(finding, pages),
    ...medicineNeeds(finding, pages),
    ...(ofStay.includes(checkId) ? stayNeeds(pages, corrected) : []),
  ];
}
