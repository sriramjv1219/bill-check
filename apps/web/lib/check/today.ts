import type { IsoDate } from "@bill-check/core";

/** The day on this phone, as YYYY-MM-DD. No language of the browser is asked, because they differ in how they write it. */
export function today(now = new Date()): IsoDate {
  const two = (part: number) => String(part).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}
