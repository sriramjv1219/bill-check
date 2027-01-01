import { expect, test, vi } from "vitest";
import { newBill, type Items } from "@bill-check/core";
import { toPaperInput } from "./input";

// A point that is still being checked, and nothing else.
const possible = vi.hoisted(() => ({ key: "CAL-01 still being checked" }));
vi.mock("@bill-check/core", async (original) => ({
  ...(await original<typeof import("@bill-check/core")>()),
  canCheck: () => true,
  judge: () => ({
    checkBill: {},
    findings: [],
    notRun: [],
    unconfirmed: [],
    possible: [possible],
  }),
}));

test("B6 S73.2 a point that is still being checked never reaches a paper", () => {
  const input = toPaperInput(newBill("t"), [], {} as Items, "discharge");
  expect(input.result!.findings).toEqual([]);
  expect(JSON.stringify(input)).not.toContain(possible.key);
});
