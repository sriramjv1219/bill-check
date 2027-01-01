import { expect, test, vi } from "vitest";
import { newBill, type Items } from "@bill-check/core";
import { toPaperInput } from "./input";

// A point that is still being checked, and nothing else.
const possible = vi.hoisted(() => ({ key: "CAL-01 still being checked" }));
const doubtful = vi.hoisted(() => ({ value: false }));
vi.mock("@bill-check/core", async (original) => ({
  ...(await original<typeof import("@bill-check/core")>()),
  toBill: () =>
    doubtful.value
      ? {
          hospital: { value: "Doubtful Clinic", clear: false },
          admitted: { value: "2026-03-03", clear: false },
          discharged: { value: "2026-03-08", clear: true },
          nights: 5,
        }
      : { nights: null },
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

test("F6 Q11 a hospital name or a date that is not clear is left blank", () => {
  doubtful.value = true;
  const input = toPaperInput(newBill("t"), [], {} as Items, "discharge");
  expect(input).toMatchObject({
    hospital: null,
    admitted: null,
    discharged: "2026-03-08",
    nights: null,
  });
});
