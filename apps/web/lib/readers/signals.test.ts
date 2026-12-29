import { expect, test } from "vitest";
import { anyOf } from "./signals";

test("a joined signal ends with the first one, for its reason, without AbortSignal.any", () => {
  const [a, b] = [new AbortController(), new AbortController()];
  const both = anyOf(a.signal, b.signal);
  expect(both.aborted).toBe(false);
  b.abort("left");
  a.abort("late");
  expect(both.reason).toBe("left");
  expect(anyOf(new AbortController().signal, b.signal).reason).toBe("left");
});
