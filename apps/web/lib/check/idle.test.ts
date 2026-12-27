import { expect, test } from "vitest";
import { hasExpired } from "./idle";

const start = Date.UTC(2026, 11, 28, 10, 0, 0);
const after = (minutes: number, seconds = 0) =>
  start + (minutes * 60 + seconds) * 1000;

test("S7.1 S9.3 a check is kept at 29:59 and erased at 30:00", () => {
  expect(hasExpired(start, start)).toBe(false);
  expect(hasExpired(start, after(29, 59))).toBe(false);
  expect(hasExpired(start, after(30))).toBe(true);
  expect(hasExpired(start, after(60 * 24))).toBe(true);
});

test("S9.7 a check from the future is erased, because its age cannot be trusted", () => {
  expect(hasExpired(start, start - 1)).toBe(true);
});
