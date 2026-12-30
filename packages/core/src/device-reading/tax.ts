import { toMoney } from "./figures";

// Tax that a bill prints in columns of its own, such as "CGST %" and "SGST Amt".

export type TaxColumn = {
  /** "cgst", "cess" and so on. */
  name: string;
  /** What stands under the heading. Null if the heading does not say. */
  kind: "percent" | "amount" | null;
  /** Central and state tax come in two halves, and one without the other is not the whole tax. */
  half: "central" | "state" | null;
};

/** Dots are left out, for "C.G.S.T", and so is the currency. */
const plain = (heading: string) =>
  heading.toLowerCase().replace(/\.|₹|\(?\b(rs|inr)\b\)?/g, "");

/**
 * A heading that is the name of a tax and nothing more. "Amount incl. GST" or "Total GST" holds more than one tax, and
 * is not read.
 */
export function taxColumnOf(heading: string): TaxColumn | null {
  const found =
    /^\W*(?:(?:central|state)\W*)?((?:c|s|i|ut)?gst|tax|cess|vat)((?:\W*(?:%|rate|amt|amount))*)\W*$/.exec(
      plain(heading),
    );
  if (!found) return null;
  const rest = found[2]!;
  const text = plain(heading);
  return {
    name: found[1]!,
    kind: /amt|amount/.test(rest)
      ? "amount"
      : /%|rate/.test(rest)
        ? "percent"
        : null,
    half: /^\W*central|cgst/.test(text)
      ? "central"
      : /^\W*state|sgst|utgst/.test(text)
        ? "state"
        : null,
  };
}

/** Whether no half of the tax is left without the other. */
export function halvesMatch(columns: TaxColumn[]): boolean {
  const count = (half: TaxColumn["half"]) =>
    columns.filter((column) => column.half === half).length;
  return count("central") === count("state");
}

/**
 * The tax of one row, from its columns: the text as printed if there is one, the sum of the amounts, or the sum of the
 * percentages. Null if the columns cannot be added up.
 */
export function taxOfRow(
  cells: { text: string; column: TaxColumn }[],
): string | null {
  // No figure is not a tax of zero.
  if (cells.length <= 1) return cells[0]?.text ?? null;
  const percentOf = (text: string) =>
    /^(\d{1,2}(?:\.\d{1,2})?)\s*%?$/.exec(text.trim())?.[1];
  const kind = ({ text, column }: (typeof cells)[number]) =>
    column.kind ?? (text.includes("%") ? "percent" : null);
  if (cells.some((cell) => kind(cell) === null)) return null;
  const amounts = cells.filter((cell) => kind(cell) === "amount");
  const percents = cells.filter((cell) => kind(cell) === "percent");
  // Every percentage needs the amount of its own tax. "Cess Amt" says nothing of "IGST %".
  const inRupees = new Set(amounts.map(({ column }) => column.name));
  // "GST %" has its rupees in "IGST Amt", or in "CGST Amt" and "SGST Amt" together.
  const whole =
    inRupees.has("igst") || (inRupees.has("cgst") && inRupees.has("sgst"));
  if (
    amounts.length &&
    percents.every(
      ({ column: { name } }) =>
        inRupees.has(name) || ((name === "gst" || name === "tax") && whole),
    )
  ) {
    const paise = amounts.map(({ text }) => toMoney(text));
    return paise.some((one) => one === null)
      ? null
      : (paise.reduce((a: number, b) => a + b!, 0) / 100).toFixed(2);
  }
  if (amounts.length) return null;
  const all = percents.map(({ text }) => percentOf(text));
  if (all.some((one) => one === undefined)) return null;
  const hundredths = all.reduce((a, b) => a + Math.round(Number(b) * 100), 0);
  return `${hundredths / 100}%`;
}
