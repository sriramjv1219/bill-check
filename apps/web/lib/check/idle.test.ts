import { expect, test } from "vitest";
import { judge } from "./idle";

const start = Date.UTC(2026, 11, 28, 10, 0, 0);
const after = (minutes: number, seconds = 0) =>
  start + (minutes * 60 + seconds) * 1000;

test("S9.1 the warning comes at 25:00, not at 24:59", () => {
  expect(judge(start, start)).toBe("keep");
  expect(judge(start, after(24, 59))).toBe("keep");
  expect(judge(start, after(25))).toBe("warn");
});

test("S7.1 S9.3 a check is kept at 29:59 and erased at 30:00", () => {
  expect(judge(start, after(29, 59))).toBe("warn");
  expect(judge(start, after(30))).toBe("idle");
  expect(judge(start, after(60 * 24))).toBe("idle");
});

test("S9.7 a check from the future is erased, because its age cannot be trusted", () => {
  expect(judge(start, start - 1)).toBe("clock");
});
