import type { Figure, SeenPage } from "./types";
import { isTrusted } from "./votes";

// Which page says when the stay began and ended, for the checks, for what they rest on, and for what is asked again.

/** The page that counts: the first that is sure of it, otherwise the first that says anything. */
export function pageFor(
  pages: SeenPage[],
  of: (page: SeenPage) => Figure<unknown>,
): SeenPage | undefined {
  const seen = pages.filter((page) => of(page).value !== null);
  return seen.find((page) => isTrusted(of(page))) ?? seen[0];
}

/** "Final" wins, whoever read it: a bill taken for an interim one would end its stay too early. */
export function billTypeOf(pages: SeenPage[]): "interim" | "final" | null {
  const said = pages.flatMap(({ billType }) => [
    billType.value,
    ...billType.votes.map(({ value }) => value),
  ]);
  return said.includes("final")
    ? "final"
    : (pageFor(pages, ({ billType }) => billType)?.billType.value ?? null);
}

/** The dates that begin and end the stay. An interim bill ends on the day it was written. */
export const stayFields = (pages: SeenPage[]) =>
  billTypeOf(pages) === "interim"
    ? (["admitted", "billDate"] as const)
    : (["admitted", "discharged"] as const);
export type StayField = "admitted" | "discharged" | "billDate";
