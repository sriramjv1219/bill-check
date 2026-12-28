import { expect, test } from "vitest";
import { toDate, toDates, toPaise, toQuantity } from "./figures";

test("S19.2 money becomes whole paise, or nothing", () => {
  for (const [text, paise] of [
    ["1,25,000.00", 12500000],
    ["125,000", 12500000],
    ["Rs. 450/-", 45000],
    ["₹ 45.50", 4550],
    ["(450.00)", -45000],
    ["450.00-", -45000],
    ["0.00", 0],
    ["1,2,500.00", null],
    ["12.5", null],
    ["(45.00", null],
    ["12a", null],
    ["", null],
  ] as const)
    expect(toPaise(text), text).toBe(paise);
  expect(toPaise(null)).toBeNull();
});

test("S19.2 a quantity becomes whole thousandths, with its unit", () => {
  expect(toQuantity("2.5")).toEqual({ milli: 2500, unit: null });
  expect(toQuantity("2 days")).toEqual({ milli: 2000, unit: "days" });
  expect(toQuantity("0.125 L")).toEqual({ milli: 125, unit: "L" });
  expect(toQuantity("1.2345")).toBeNull();
  expect(toQuantity(null)).toBeNull();
});

test("S19.2 the day comes first, and a day that cannot exist is empty", () => {
  for (const [text, day] of [
    ["07-10-26", "2026-10-07"],
    ["07/10/2026", "2026-10-07"],
    ["07.10.26", "2026-10-07"],
    ["7-Oct-26 14:30", "2026-10-07"],
    ["2026-10-07", "2026-10-07"],
    ["29-02-28", "2028-02-29"],
    ["29-02-26", null],
    ["13-25-26", null],
    ["07 Foo 2026", null],
    ["12", null],
  ] as const)
    expect(toDate(text), text).toBe(day);
  expect(toDates("07-10-26 - 09-10-26")).toEqual({
    from: "2026-10-07",
    to: "2026-10-09",
  });
  expect(toDates("Tablet")).toBeNull();
});
