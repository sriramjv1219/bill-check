import type { IsoDate } from "./schema";

// How figures and dates are shown to a family. The same on every phone, whatever its language.

/** 12500000 paise are ₹1,25,000.00. */
export function rupees(paise: number): string {
  const digits = String(Math.abs(paise)).padStart(3, "0");
  const whole = digits.slice(0, -2);
  const last = whole.slice(-3);
  // Indian grouping: the last three figures, then pairs.
  const before = whole.slice(0, -3).replace(/\B(?=(\d\d)+$)/g, ",");
  const sign = paise < 0 ? "−" : "";
  return `${sign}₹${before && `${before},`}${last}.${digits.slice(-2)}`;
}

/** 1500 thousandths are 1.5. */
export const quantity = (milli: number): string => String(milli / 1000);

const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");

/** 2026-12-24 is 24 Dec 2026. */
export function day(date: IsoDate): string {
  const [year, month, day] = date.split("-").map(Number);
  return `${day} ${months[month! - 1]} ${year}`;
}
