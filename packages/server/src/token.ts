import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

// A session is a random number and an end, signed by us. It says nothing about the family, and is stored nowhere.

const hours4 = 4 * 60 * 60 * 1000;

const sign = (text: string, secret: string) =>
  createHmac("sha256", secret).update(text).digest("base64url");

export function newToken(secret: string, now: number) {
  const until = now + hours4;
  const text = `${randomUUID()}.${until}`;
  return {
    token: `${text}.${sign(text, secret)}`,
    expiresAt: new Date(until).toISOString(),
  };
}

export function isToken(token: string, secret: string, now: number): boolean {
  const [id = "", until = "", signature = "", ...more] = token.split(".");
  if (more.length || !(Number(until) > now)) return false;
  const right = Buffer.from(sign(`${id}.${until}`, secret));
  const given = Buffer.from(signature);
  return right.length === given.length && timingSafeEqual(right, given);
}

/** The random number of a token that was checked. */
export const sessionOf = (token: string) => token.split(".")[0]!;
