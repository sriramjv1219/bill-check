import { describe, expect, test } from "vitest";
import { keys, scored, sum, wrongOf } from "./made-up-bills";

// S50, S54.5: a photo bill whose AI help ends halfway.

describe("S50 AI fails halfway", () => {
  // Bills that need help on three pages or more.
  const some = keys.filter(({ bill }) =>
    ["bill-026", "bill-053"].includes(bill),
  );

  test.each(some)(
    "S50.2 $bill: what was read stays, and Try again ends as if nothing had failed",
    async (key) => {
      const whole = await scored(key);
      let isBusy = true;
      const half = await scored(key, {
        says: (count) => (isBusy && count > 4 ? { say: "BUSY" } : {}),
      });
      expect(half.record.noHelp).toMatchObject({ code: "BUSY" });
      expect(wrongOf(half)).toEqual([]);
      expect(sum([half]).extra).toEqual([]);
      const before = half.sent.length;
      const done = half.sent.filter((_, i) => i < 2);

      isBusy = false;
      const { looks } = await half.opened.reading.forgetFailed();
      half.opened.change({ noHelp: null, looks });
      const again = await half.goOn();
      expect(again.judged.findings).toEqual(whole.judged.findings);
      expect(again.judged.unconfirmed).toEqual(whole.judged.unconfirmed);
      // Nothing that was answered is asked again.
      expect([...done, ...again.sent.slice(before)]).toEqual(whole.sent);
    },
    120_000,
  );

  test.each(["UNREADABLE", "BAD_READING", "COST_LIMIT"])(
    "S50.3 S50.6 every request ends with %s: nothing wrong is said",
    async (say) => {
      const failed = await scored(some[0]!, {
        says: (count) => (count > 2 ? { say } : {}),
      });
      expect(wrongOf(failed)).toEqual([]);
      expect(sum([failed]).extra).toEqual([]);
    },
    120_000,
  );
});
