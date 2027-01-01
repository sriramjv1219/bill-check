// The deletion code: 26 letters and numbers, which hold 130 random bits. The chance is made on the phone, not here.

/** Without I, L, O and U, which are easy to take for another letter or digit. */
const letters = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const codeLength = 26;

/** The code from 26 random bytes. Each letter takes five bits of one byte, so all are equally likely. */
export function codeFrom(random: Uint8Array): string {
  if (random.length < codeLength) throw new Error("not enough chance");
  return Array.from(
    random.slice(0, codeLength),
    (byte) => letters[byte & 31],
  ).join("");
}

/** What was typed, as a code, or null if it cannot be one. */
export function toCode(typed: string): string | null {
  const plain = typed
    .toUpperCase()
    .replace(/[\s\-–—]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");
  return new RegExp(`^[${letters}]{${codeLength}}$`).test(plain) ? plain : null;
}

/** In groups of four, as it is shown and written down. */
export const inGroups = (code: string) => code.match(/.{1,4}/g)!.join("-");
