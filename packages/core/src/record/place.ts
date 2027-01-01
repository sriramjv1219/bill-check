import cityList from "../data/cities.json" with { type: "json" };

// What of a hospital's name and city may be kept. Both come only from the bill. Anything in doubt is left out.

// F7 Q2: assumed. Only a text that says that it is a hospital, so that a person's name alone is never kept. "Medical"
// alone does not say so: it also stands in a ward, a treatment and a doctor's speciality.
const saysHospital =
  /(?<![\p{L}])(hospitals?|clinics?|nursing home|medical (centre|center|college|institute|sciences)|institute|medicity|health ?care)(?![\p{L}])/u;
/** Words that show that more than the name was read into the line. */
const notOfAName =
  /(?<![\p{L}])(patient|name|uhid|uh id|mrn|ip no|op no|mr|mrs|ms|miss|master|smt|shri|kumari|dear|doctor|consultant|baby of|s\/o|w\/o|d\/o|c\/o|age|yrs|years|male|female|date|doa|dod|dob|ward|icu|record|claim|bill|invoice|receipt|address|road|phone|ph|mob|mobile|email|policy|gstin|diagnosis|fever|disease|admitted)(?![\p{L}])/u;
/** A row that gives a number of a person or their papers, whatever stands in its amount column. */
const ofAPerson =
  /(?<![\p{L}])(uhid|uh id|mrn|mr no|ip ?no|op ?no|ipd no|phone|mobile|(contact|ph|pan|card|id|reg|registration|bill|invoice|receipt) (no|number)|patient (name|id|no|number)|policy|aadhaa?r|gstin|a\/c|account|pin ?code|member|claim|tpa)(?![\p{L}])/u;

// F7 Q16: assumed.
export const namesAPerson = (text: string) =>
  ofAPerson.test(text.toLowerCase().replace(/[.:#]+/g, " "));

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
  // Any digit: a date, a number or an age can stand beside the name.
  if (!part || /\p{N}/u.test(part) || /@|www\./.test(part)) return null;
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
