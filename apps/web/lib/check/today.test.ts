import { expect, test, vi } from "vitest";
import { today } from "./today";

test("S30.3 the day is written the same way in every browser", () => {
  // Some browser versions write a Canadian date as month/day/year. Then every date would count as still to come.
  vi.spyOn(Date.prototype, "toLocaleDateString").mockReturnValue("1/5/2026");
  expect(today(new Date(2026, 0, 5, 0, 1))).toBe("2026-01-05");
  expect(today(new Date(2026, 11, 29, 23, 59))).toBe("2026-12-29");
  vi.restoreAllMocks();
});
