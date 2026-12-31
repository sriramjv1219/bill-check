import type { FigureField, Reader } from "../schema";
import { dueOf, paiseOf, type Group } from "./groups";
import type { Proof, SeenPage, SeenRow } from "./types";
import { isReadTwice, isSeenTwice, isTrusted, readBy, voices } from "./votes";

// Where a sum proves figures. Each of the three ways has its own strict limits, and none searches for a mix of readings
// that works.

const readers = ["paddle", "tesseract", "ai_1", "ai_2", "ai_3"] as const;

/** The quantity, rate and amount of one reading. */
type Three = { qty: number; rate: number; amount: number };
const three = ["qty", "rate", "amount"] as const;

function threeOf(row: SeenRow, reader: Reader): Three | null {
  const [qty, rate, amount] = three.map((name) =>
    readBy(row.figures[name], reader),
  );
  return typeof qty === "number" &&
    typeof rate === "number" &&
    typeof amount === "number"
    ? { qty, rate, amount }
    : null;
}

const multiplies = ({ qty, rate, amount }: Three) =>
  qty * rate === amount * 1000;

/**
 * With a quantity of 1, 10, 100 or 1,000, the rate and the amount have the same digits. One slip can spoil both, and
 * the sum still works. Then another reading must have the same rate or the same amount.
 */
const sameDigits = [1000, 10_000, 100_000, 1_000_000];
const isGuarded = (
  row: SeenRow,
  reader: Reader,
  { qty, rate, amount }: Three,
) =>
  !sameDigits.includes(qty) ||
  othersOf(row, reader).some(
    (other) =>
      readBy(row.figures.rate, other) === rate ||
      readBy(row.figures.amount, other) === amount,
  );

const othersOf = (row: SeenRow, reader: Reader) =>
  row.readers.filter((other) => voices([reader, other]) > 1);

/** The row with these figures proven. What two readings gave already stays so. */
function withProof(
  row: SeenRow,
  values: Partial<Three>,
  proof: Proof,
): SeenRow {
  const figures = { ...row.figures };
  for (const name of three) {
    const value = values[name];
    const figure = figures[name];
    if (value !== undefined && figure && !isTrusted(figure))
      figures[name] = { ...figure, value, trust: "adds_up", proof };
  }
  return { ...row, figures };
}

const isFixed = (row: SeenRow) =>
  row.exact || three.some((name) => row.figures[name]?.trust === "corrected");

/**
 * With a discount or a tax of its own, a line does not have to come to quantity x rate. Then the sum speaks against what
 * was read: a rate that is misread as the amount with its tax would fit.
 */
const isPlain = ({ figures }: SeenRow) =>
  ![figures.discount, figures.tax].some((figure) =>
    figure?.votes.some(({ value }) => value),
  );

/** One reading's quantity x rate is its amount, to the paisa, and no other reading says anything else. */
export function byProduct(row: SeenRow): SeenRow {
  if (isFixed(row) || !isPlain(row)) return row;
  for (const reader of readers) {
    const own = threeOf(row, reader);
    if (!own || !multiplies(own)) continue;
    const others = othersOf(row, reader);
    // Also another look of the same AI: if it says something else, nobody knows.
    const differs = row.readers.some((other) =>
      three.some((name) => {
        const value = readBy(row.figures[name], other);
        return value !== null && value !== own[name];
      }),
    );
    if (others.length && !differs && isGuarded(row, reader, own))
      return withProof(row, own, "product");
  }
  return row;
}

/**
 * AI has looked, and the readings still differ. A reading that multiplies is used if the printed total supports its
 * amount: two readings agree on that total, and it fits exactly with every other amount of the group, all trusted.
 */
export function byPrintedTotal(group: Group): SeenRow | null {
  const due = provenDue(group);
  if (group.blocked || due === null) return null;
  const open = group.rows.filter(({ figures }) => !isTrusted(figures.amount));
  const [row] = open;
  if (
    !row ||
    open.length > 1 ||
    isFixed(row) ||
    !isPlain(row) ||
    !isSeenTwice(row) ||
    !row.readers.some((reader) => reader.startsWith("ai"))
  )
    return null;
  const left =
    due -
    group.rows.reduce((sum, one) => sum + (one === row ? 0 : paiseOf(one)!), 0);
  const found = readers.flatMap((reader) => {
    const own = threeOf(row, reader);
    const isOpen = (name: FigureField, value: number) =>
      !isTrusted(row.figures[name]) || row.figures[name]!.value === value;
    return own &&
      multiplies(own) &&
      own.amount === left &&
      isOpen("qty", own.qty) &&
      isOpen("rate", own.rate) &&
      isGuarded(row, reader, own)
      ? [own]
      : [];
  });
  // 5 x 11.70 and 10 x 5.85 come to the same. Then nobody knows which it is.
  return new Set(found.map(({ qty }) => qty)).size === 1
    ? withProof(row, found[0]!, "product")
    : null;
}

/** What the rows have to come to, if two readings agree on the total and on every line between. */
const provenDue = (group: Group) =>
  [...group.totals.slice(0, 1), ...group.between].every(
    ({ figure }) => isReadTwice(figure) && figure.readAs === undefined,
  )
    ? dueOf(group)
    : null;

/**
 * Total proof: the amounts of one reading alone, over every row of the group, add up exactly to a total that two
 * readings agree on. It proves amounts, and nothing else of their rows.
 */
export function byTotal(group: Group): SeenRow[] {
  const due = provenDue(group);
  if (group.blocked || due === null) return [];
  const known = ({ exact, figures }: SeenRow) =>
    exact || figures.amount?.trust === "corrected";
  const proven = readers.flatMap((reader) => {
    const amounts = group.rows.map((row) =>
      known(row) ? paiseOf(row) : readBy(row.figures.amount, reader),
    );
    const sum = amounts.reduce<number>(
      (all, one) => all + (typeof one === "number" ? one : NaN),
      0,
    );
    return sum === due ? [amounts as number[]] : [];
  });
  const [amounts] = proven;
  // Two readings with different amounts both add up, or it speaks against what two readings gave: nothing is proven.
  if (
    !amounts ||
    proven.some((other) => other.some((one, i) => one !== amounts[i])) ||
    group.rows.some(
      (row, i) => isTrusted(row.figures.amount) && paiseOf(row) !== amounts[i],
    )
  )
    return [];
  return group.rows.map((row, i) =>
    known(row) ? row : withProof(row, { amount: amounts[i]! }, "total"),
  );
}

/** The pages with some of their rows replaced. */
export function withRows(pages: SeenPage[], changed: SeenRow[]): SeenPage[] {
  const by = new Map(changed.map((row) => [row.id, row]));
  return changed.length
    ? pages.map((page) => ({
        ...page,
        rows: page.rows.map((row) => by.get(row.id) ?? row),
      }))
    : pages;
}
