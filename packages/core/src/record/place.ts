import cityList from "../data/cities.json" with { type: "json" };

// What of a hospital's name and city may be kept. Both come only from the bill. Anything in doubt is left out.

// F7 Q2: assumed. Only a text that says that it is a hospital, so that a person's name alone is never kept.
const saysHospital =
  /(?<![\p{L}])(hospitals?|clinics?|nursing home|medical|institute|medicity|health ?care)(?![\p{L}])/u;
/** Words that show that more than the name was read into the line. */
const notOfAName =
  /(?<![\p{L}])(patient|name|uhid|mrn|ip no|op no|mr|mrs|ms|master|baby of|s\/o|w\/o|d\/o|c\/o|bill|invoice|receipt|address|road|phone|mobile|email|policy|gstin|diagnosis|admitted)(?![\p{L}])/u;
const company = /(?<![\p{L}])(\(p\)|pvt|private|limited|ltd|llp)(?![\p{L}])/gu;

const mostLetters = 80;
const mostWords = 10;

/** The name in small letters, without "Pvt Ltd", punctuation or an address, or null if it is not kept. */
export function tidyHospital(name: string | null): string | null {
  if (!name) return null;
  const part = name
    .normalize("NFC")
    .toLowerCase()
    .split(/[,|;\n]| [-–—] /)
    .find((one) => saysHospital.test(one));
  if (!part || /\d{3}/.test(part) || /@|www\./.test(part)) return null;
  if (notOfAName.test(part)) return null;
  const tidy = part
    .replace(/\(p\)/g, " ")
    .replace(/[^\p{L}\p{M}\p{N}&]+/gu, " ")
    .replace(company, " ")
    .replace(/\s+/g, " ")
    .trim();
  const isShort =
    tidy.length <= mostLetters && tidy.split(" ").length <= mostWords;
  return isShort && saysHospital.test(tidy) ? tidy : null;
}

const cityByName = new Map(
  cityList.cities.flatMap(([city, ...others]) =>
    [city!, ...others].map((name) => [name.toLowerCase(), city!] as const),
  ),
);

// F7 Q3: assumed. Only a city of our list, and nothing of the rest of an address.
export function cityOf(name: string | null): string | null {
  const plain = name
    ?.toLowerCase()
    .replace(/[^\p{L}]+/gu, " ")
    .trim();
  return (plain && cityByName.get(plain)) || null;
}
