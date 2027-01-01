import cityList from "../data/cities.json" with { type: "json" };

// What of a hospital's name and city may be kept. Both come only from the bill. Anything in doubt is left out.

// F7 Q2: assumed. Only a text that says that it is a hospital, so that a person's name alone is never kept. "Medical"
// alone does not say so: it also stands in a ward, a treatment and a doctor's speciality.
const saysHospital =
  /(?<![\p{L}])(hospitals?|clinics?|nursing home|medical (centre|center|college|institute|sciences)|institute|medicity|health ?care)(?![\p{L}])/u;
/** Words that show that more than the name was read into the line. */
const notOfAName =
  /(?<![\p{L}])(patient|name|uhid|uh id|mrn|ip no|op no|mr|mrs|ms|miss|master|pt|smt|kumari|dear|doctor|consultant|baby of|s\/o|w\/o|d\/o|c\/o|age|yrs|years|male|female|date|doa|dod|dob|ward|icu|record|claim|bill|invoice|receipt|address|road|phone|ph|mob|mobile|email|policy|gstin|diagnosis|fever|disease|admitted)(?![\p{L}])/u;
/** Words of a row that gives a number of a person or their papers, whatever stands in its amount column. */
const alwaysOfAPerson =
  /(?<![\p{L}])(uhid|uhidno|uh id|mrn|gstin|aadhaa?r|policy (no|number)|patient (no|nos|number|name))(?![\p{L}])/u;
/**
 * These also name charges, such as "Mobile X-Ray", "Registration Charges" or "Bed Pan". They tell of a person only
 * where a number or the word for one follows. A few tell of one also where nothing follows.
 */
const ofAPersonWithANumber =
  /(?<![\p{L}])(phone|mobile|mob|ph|contact|pan|card|policy|claim|tpa|member|account|a c|pin ?code|reg|regn|registration|bill|invoice|receipt|admission|mrd|ipd|patient id|id|tel|telephone|whatsapp|helpline|umr|abha|passport)( ?(no|nos|number|id)(?![\p{L}])| ?\d{3})/u;
/** These stand in many charges, also beside a number, so only the word for a number tells of a person. */
const ofAPersonWithTheWord =
  /(?<![\p{L}])(cell|cr|hosp|hospital|emergency|insurance) ?(no|nos|number|id)(?![\p{L}])/u;
/** A phone number can begin with the code of the country, and a policy or an account with letters. */
const ofAPhone =
  /(?<![\p{L}])(phone|mobile|mob|ph|contact|tel|telephone|whatsapp) ?91 ?\d{3}/u;
const ofAPolicy =
  /(?<![\p{L}])(policy|claim|tpa|member|account|a c|patient id) ?\p{L}{1,4} ?\d{4}/u;
/**
 * On bills "IP" also marks a medicine of the Indian Pharmacopoeia, and "MR" one that is released slowly, each with its
 * strength. So only a word for a number, or a long one with no unit, tells of a person.
 */
const ofAPatient =
  /(?<![\p{L}])(mr|ip|op)( ?(no|nos|number|id)(?![\p{L}])| ?\d{5,}(?![\p{N}]| ?(mg|ml|mcg|gm|g|iu)(?![\p{L}])))/u;
/** A row that begins with one of these marks and a number is not a medicine: a medicine's name stands before it. */
const beginsWithAPatient = /^(mr|ip|op|ipd) ?\d{2}/u;
const ofALongNumber =
  /(?<![\p{L}])(mr|ip|op)( \d{1,4})+ ?\d{5,}(?![\p{N}]| ?(mg|ml|mcg|gm|g|iu)(?![\p{L}]))/u;
const ofAPersonAtTheEnd = /(?<![\p{L}])(mobile|phone|patient id)$/u;

const rules = [
  alwaysOfAPerson,
  ofAPersonWithANumber,
  ofAPhone,
  ofAPersonWithTheWord,
  ofAPolicy,
  ofAPatient,
  beginsWithAPatient,
  ofALongNumber,
  ofAPersonAtTheEnd,
];

// F7 Q16: assumed.
export function namesAPerson(text: string) {
  const plain = text
    .toLowerCase()
    // "U.H.I.D." is one word.
    .replace(/(?<=(?<![\p{L}])\p{L})\.(?=\p{L}(?![\p{L}]))/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  return rules.some((rule) => rule.test(plain));
}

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
  // "Shri" and "Sri" open the names of many hospitals. Anywhere later they more likely open the name of a person.
  const later = [
    ...part.trim().matchAll(/(?<![\p{L}])(shri|sri|shree)(?![\p{L}])/gu),
  ];
  if (notOfAName.test(part) || later.some(({ index }) => index > 0))
    return null;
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
