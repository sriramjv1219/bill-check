import catalogue from "./data/catalogue.json" with { type: "json" };
import type { Category } from "./categories";

// Knows which item a printed name is. A name that is only close to one is never matched. This is apart from the rest
// of the package, so that the list is loaded only when a bill is read.

export type CatalogueItem = {
  id: string;
  names: string[];
  category: Category;
  /** Charged once for each day. */
  perDay: boolean;
  /** For a medicine. The strength is empty if the usual name has none. */
  drug: { generic: string; strength: string; form: string } | null;
};

export type Items = {
  version: number;
  find: (text: string) => CatalogueItem | null;
  byId: (id: string) => CatalogueItem | null;
  /** Whether the text is written exactly like a name in the list. Only capitals can differ. */
  isSpelled: (text: string) => boolean;
};

const units: Record<string, [string, number]> = {
  mcg: ["mcg", 1],
  ug: ["mcg", 1],
  mg: ["mcg", 1000],
  g: ["mcg", 1_000_000],
  gm: ["mcg", 1_000_000],
  gms: ["mcg", 1_000_000],
  gram: ["mcg", 1_000_000],
  ml: ["ml", 1],
  l: ["ml", 1000],
  ltr: ["ml", 1000],
  iu: ["iu", 1],
  units: ["iu", 1],
};

const forms: Record<string, string> = {
  inj: "injection",
  injection: "injection",
  vial: "injection",
  ampoule: "injection",
  amp: "injection",
  tab: "tablet",
  tabs: "tablet",
  tablet: "tablet",
  tablets: "tablet",
  cap: "capsule",
  caps: "capsule",
  capsule: "capsule",
  capsules: "capsule",
  inf: "infusion",
  infusion: "infusion",
  syp: "syrup",
  syr: "syrup",
  syrup: "syrup",
  susp: "suspension",
  suspension: "suspension",
  neb: "nebuliser solution",
  respule: "nebuliser solution",
  respules: "nebuliser solution",
  oint: "ointment",
  ointment: "ointment",
  cream: "cream",
  gel: "gel",
  drops: "drops",
  sachet: "sachet",
  supp: "suppository",
  suppository: "suppository",
  solution: "solution",
  soln: "solution",
};

const longest = (words: string[]) =>
  words.toSorted((a, b) => b.length - a.length).join("|");

/** An amount with its unit, also where a photo reader left out the space after it: "Ceftriaxone1gInj". */
const amount = new RegExp(
  String.raw`(\d+(?:\.\d+)?)\s*(${longest(Object.keys(units))})(?![a-z])`,
  "g",
);
const touching = new RegExp(
  String.raw`(\d\s*(?:${longest(Object.keys(units))}))(?=(?:${longest(Object.keys(forms))})\b)`,
  "g",
);

/** Lower case, single spaces, and "650 mg" as "650mg". */
const tidy = (text: string) =>
  text
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\s+/g, " ")
    .replace(amount, "$1$2")
    .trim();

/** Only letters and digits. The point in 2.5 stays, because 25 is another strength. */
const compact = (text: string) =>
  tidy(text).replace(/(?<!\d)\.|\.(?!\d)|[^a-z0-9.%]/g, "");

/**
 * The generic name, strength and form as one text, or null if there is no form or strength. 1g is 1000mg. The order
 * they are printed in means nothing: "Tab Paracetamol 650mg" is "Paracetamol 650mg Tab".
 */
function drugKey(text: string): string | null {
  const spaced = tidy(text).replace(touching, "$1 ");
  const strengths: string[] = [];
  const found = new Set<string>();
  const rest = spaced
    .replace(amount, (_, number: string, unit: string) => {
      const [base, times] = units[unit]!;
      strengths.push(`${Math.round(Number(number) * times * 1000)}${base}`);
      return " ";
    })
    .replace(/[a-z]+/g, (word) => {
      if (forms[word]) found.add(forms[word]);
      // Standards of the pharmacopoeia, such as "Paracetamol IP".
      return forms[word] || /^([ibu]p|usp)$/.test(word) ? " " : word;
    });
  const generic = compact(rest);
  if (!generic || found.size !== 1) return null;
  return [generic, strengths.toSorted().join("+"), ...found].join("|");
}

/** "Consultant Visit - Dr Rao" is a consultant visit. Who came does not change what it is. */
const withoutDoctor = (text: string) =>
  text.replace(/[\s\-–:,(]+(?:(?:Dr|DR|dr)(?:\.|\s)|Dr[A-Z]).*$/, "");

/** Makes a list ready to be searched. */
export function createItems({
  version,
  items,
}: {
  version: number;
  items: CatalogueItem[];
}): Items {
  const byName = new Map<string, CatalogueItem>();
  const byDrug = new Map<string, CatalogueItem>();
  const spelled = new Set<string>();
  for (const item of items)
    for (const name of item.names) {
      byName.set(compact(name), item);
      spelled.add(name.toLowerCase());
      const key = item.drug && drugKey(name);
      if (key) byDrug.set(key, item);
    }
  const search = (text: string) => {
    const key = drugKey(text);
    return byName.get(compact(text)) ?? (key && byDrug.get(key)) ?? null;
  };
  return {
    version,
    find: (text) => search(text) || search(withoutDoctor(text)) || null,
    byId: (id) => items.find((item) => item.id === id) ?? null,
    isSpelled: (text) => spelled.has(text.toLowerCase()),
  };
}

export const items = createItems(
  catalogue as { version: number; items: CatalogueItem[] },
);
