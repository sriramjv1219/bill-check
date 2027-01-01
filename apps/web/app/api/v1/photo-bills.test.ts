import { beforeAll, describe, expect, test } from "vitest";
import { scoreSheet } from "@/lib/test-tools/check-bills";
import { styleOf } from "@/lib/test-tools/photo-bills";
import { keys, scored, sum, wrongOf, type Scored } from "./made-up-bills";

// S49, S50, S54.1: every made-up photo bill through the whole reading of the app.

describe("every made-up photo bill, with AI that reads right", () => {
  let all: Scored[];
  beforeAll(async () => {
    all = [];
    for (const key of keys) all.push(await scored(key));
  }, 600_000);

  test("S51.1 S54.1 no wrong figure is trusted, and there is no extra point", () => {
    expect(all.flatMap(wrongOf)).toEqual([]);
    expect(sum(all).extra).toEqual([]);
  });

  test("S52.1 a real error that is not shown is named", () => {
    const silent = all.flatMap((one) =>
      Object.entries(scoreSheet([one])).flatMap(([id, { missed }]) =>
        [...one.judged.unconfirmed, ...one.judged.notRun].some(
          ({ checkId }) => checkId === id,
        )
          ? []
          : missed,
      ),
    );
    expect(silent).toEqual([]);
  });

  test("S49.3 S49.6 a page is asked about at most three times, and a bill without a doubt never", () => {
    for (const { sent, record, judged } of all) {
      const perPage = Map.groupBy(
        sent.filter(({ look, why }) => look === "check" && why !== "confirm"),
        ({ page }) => page,
      );
      for (const looks of perPage.values())
        expect(looks.length).toBeLessThanOrEqual(3);
      expect(record.looksUsed).toBeLessThanOrEqual(record.extraLooks);
      if (!sent.length) expect(record.token).toBeNull();
      // What is still open cannot be asked about any more.
      expect(judged.evidence.toConfirm).toEqual([]);
    }
  });

  test("S54.1 the points that are found, and what was asked for", () => {
    const of = (style: string) => {
      const own = all.filter(({ key }) => styleOf(key) === style);
      const { found, expected } = sum(own);
      const looks: Record<string, number> = {};
      for (const { look, want = "page", why } of own.flatMap(
        ({ sent }) => sent,
      )) {
        const name = `${look} ${want} ${why}`;
        looks[name] = (looks[name] ?? 0) + 1;
      }
      return { points: `${found} of ${expected}`, ...looks };
    };
    expect({
      good: of("good-photo"),
      poor: of("poor-photo"),
    }).toMatchInlineSnapshot(`
      {
        "good": {
          "again rows confirm": 1,
          "check rows rows_disagree": 44,
          "check totals total_doubtful": 2,
          "points": "100 of 106",
        },
        "poor": {
          "check rows rows_disagree": 35,
          "first page too_doubtful": 4,
          "points": "39 of 47",
          "retake page too_doubtful": 2,
        },
      }
    `);
  });
});
