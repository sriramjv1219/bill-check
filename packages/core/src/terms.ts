import list from "./data/terms.json" with { type: "json" };

// The billing words that can be tapped. Q9: decided by the founder. The words and their sentences are in data/terms.json.

export type Explained = { name: string; meaning: string };
export type Part = string | Explained;

const meanings = new Map(
  list.terms.flatMap(({ words, meaning }) =>
    words.map((word) => [word.toLowerCase(), meaning] as const),
  ),
);
const found = new RegExp(
  `(?<![\\p{L}\\p{N}])(${list.terms
    .flatMap(({ words }) => words)
    // The longer name first, so that "Gross total" is not cut short.
    .sort((a, b) => b.length - a.length)
    .join("|")})(?![\\p{L}\\p{N}])`,
  "giu",
);
/** Words after a billing word that make it another word, such as "Advance Life Support". */
const unless = new Map(
  list.terms.flatMap(({ words, notBefore }) =>
    notBefore
      ? words.map((word) => [word.toLowerCase(), notBefore] as const)
      : [],
  ),
);
/** "OT" is the theatre, and "ot" is nothing. */
const abbreviations = new Set(
  list.terms
    .flatMap(({ words }) => words)
    .filter((word) => word.length <= 3 && word === word.toUpperCase()),
);

/** The text in pieces, with each billing word apart from the rest. */
export function withTerms(text: string): Part[] {
  const parts: Part[] = [];
  let done = 0;
  for (const match of text.matchAll(found)) {
    const [name] = match;
    if (abbreviations.has(name.toUpperCase()) && name !== name.toUpperCase())
      continue;
    const next = /^\W*(\p{L}+)/u.exec(text.slice(match.index + name.length));
    if (
      unless.get(name.toLowerCase())?.includes(next?.[1]?.toLowerCase() ?? "")
    )
      continue;
    if (match.index > done) parts.push(text.slice(done, match.index));
    parts.push({ name, meaning: meanings.get(name.toLowerCase())! });
    done = match.index + name.length;
  }
  if (done < text.length) parts.push(text.slice(done));
  return parts;
}
