import { categoryOfSection } from "../categories";
import { isBillPage, type PageRule } from "./types";

const isSectionName = (name: string) =>
  categoryOfSection(name) !== "admin_other";

/** F4 Q9: assumed. F4 S60: totals for each section, and no items, quantities or rates. */
export const summaryBill: PageRule = (all, answers) => {
  if (answers.some(({ ask }) => ask === "summary_bill")) return null;
  const pages = all.filter(isBillPage);
  if (!pages.length || pages.some(({ read }) => !read)) return null;
  if (pages.some(({ hasQtyOrRate }) => hasQtyOrRate)) return null;
  const rows = pages.flatMap(({ lines }) => lines);
  if (!rows.every(({ text }) => isSectionName(text))) return null;
  const named = [
    ...rows.map(({ text }) => text),
    ...pages.flatMap(({ subtotals }) =>
      subtotals.flatMap(({ section }) => section ?? []),
    ),
  ].filter(isSectionName);
  return new Set(named.map((name) => name.toLowerCase())).size >= 2
    ? { ask: "summary_bill" }
    : null;
};
