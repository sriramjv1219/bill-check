/** Words that accuse. The app never writes one. A family may, and is then warned gently. */
const accusing =
  /\b(fraud\w*|scam\w*|cheat\w*|illegal\w*|overcharg\w*|guilty)\b/i;

/** The first such word in a text, or null. */
export const accusingWord = (text: string): string | null =>
  accusing.exec(text)?.[0] ?? null;
