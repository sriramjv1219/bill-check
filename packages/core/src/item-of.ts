import { categoryOfSection } from "./categories";
import { alike } from "./device-reading/columns";
import type { Items } from "./items";

// Finds the item of our list that a row is about.

/** The item that the readers' names stand for. If they name two items, nobody knows which one it is. */
export function itemOf(names: string[], section: string | null, items: Items) {
  const found = new Set(names.flatMap((name) => items.find(name) ?? []));
  const [item] = found;
  const groups = new Set([...found].map(({ category }) => category));
  return {
    itemId: item && found.size === 1 ? item.id : null,
    // Without a heading above it, a charge such as "Pharmacy" says itself where it belongs.
    category:
      item && groups.size === 1
        ? item.category
        : categoryOfSection(section ?? names[0] ?? null),
  };
}

const plain = (value: string) =>
  value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/**
 * The name to show, of those that the readers saw. They can differ in a space or a letter. The one that is written as in
 * our list has it right. One that has less on it than the other is cut short.
 */
export const spelledAs = (names: string[], shown: string, items: Items) =>
  names.find(
    (one) => items.isSpelled(one) && alike(plain(one), plain(shown)) >= 0.8,
  ) ?? shown;
