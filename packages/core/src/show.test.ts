import { expect, test } from "vitest";
import { day, quantity, rupees } from "./show";

test.each([
  [0, "₹0.00"],
  [5, "₹0.05"],
  [99_900, "₹999.00"],
  [100_000, "₹1,000.00"],
  [9_999_950, "₹99,999.50"],
  [12_500_000, "₹1,25,000.00"],
  [1_234_567_890, "₹1,23,45,678.90"],
  [-1250, "−₹12.50"],
])("%i paise are shown as %s", (paise, text) => {
  expect(rupees(paise)).toBe(text);
});

test("a quantity has no more figures than it needs", () => {
  expect([2000, 1500, 125, 0].map(quantity)).toEqual([
    "2",
    "1.5",
    "0.125",
    "0",
  ]);
});

test("S30.5 dates and amounts are shown as Indian families write them", () => {
  expect(day("2026-12-24")).toBe("24 Dec 2026");
  expect(day("2027-01-05")).toBe("5 Jan 2027");
  expect(rupees(12_500_000)).toBe("₹1,25,000.00");
});
