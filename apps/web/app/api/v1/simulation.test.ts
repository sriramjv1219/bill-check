import { appendFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import {
  add,
  emptyTally,
  measuredMistakes,
  numbersFrom,
  simulate,
  wrongDigits,
  type Setup,
} from "./simulation";

// S54.4. A small part of it runs with every check. The whole of it takes many minutes, and is started by hand:
// SIMULATION=results.txt SEEDS=8 PART=0/12 npx vitest run app/api/v1/simulation.test.ts

const { SIMULATION, SEEDS = "8", PART = "0/1", ONLY = "" } = process.env;

const routes = ["device_first", "ai_first"] as const;
const ais = ["one", "two"] as const;
const main = routes.flatMap((route) =>
  ais.flatMap((ai) =>
    [0.98, 0.97].flatMap((right) =>
      [0.2, 0.3, 0.4, 0.6].map((repeat) => ({ route, ai, right, repeat })),
    ),
  ),
);
const at30 = main.filter(({ repeat }) => repeat === 0.3);
const rows: [string, Omit<Setup, "seeds">][] = [
  ...main.map((one): [string, Omit<Setup, "seeds">] => ["all pages", one]),
  // S65.3: F4 asks about missing pages, with each answer to "Is every page here?".
  ...at30.flatMap((one) =>
    (["yes", "not_sure"] as const).map(
      (everyPage): [string, Omit<Setup, "seeds">] => [
        "one page missing",
        { ...one, missing: true, everyPage },
      ],
    ),
  ),
  // Not in the design: AI is misled by the photo where a reader of the phone was.
  ...at30
    .filter(({ route }) => route === "device_first")
    .map((one): [string, Omit<Setup, "seeds">] => [
      "AI shares 30% with the phone",
      { ...one, withPhone: 0.3 },
    ]),
];

describe.runIf(SIMULATION)("S54.4 the whole simulation", () => {
  const mistakes = measuredMistakes();
  const [at = 0, of = 1] = PART.split("/").map(Number);
  test.each(rows.filter(([name]) => name.includes(ONLY)))(
    "%s %o",
    async (name, setup) => {
      const seeds = Number(SEEDS);
      const tally = await simulate(
        { ...setup, seeds, part: { of, at } },
        mistakes,
      );
      appendFileSync(
        SIMULATION!,
        `${JSON.stringify({ name, ...setup, tally })}\n`,
      );
    },
    3_600_000,
  );
});

describe("S54.4 the simulation itself", () => {
  test("the same seed gives the same misreads, and each is another figure", () => {
    const r = numbersFrom(7);
    const some = Array.from({ length: 200 }, () => wrongDigits("1234.50", r));
    const again = numbersFrom(7);
    expect(some).toEqual(
      Array.from({ length: 200 }, () => wrongDigits("1234.50", again)),
    );
    expect(some).not.toContain("1234.50");
    expect(some.every((one) => /^\d+\.\d\d$/.test(one))).toBe(true);
  });

  test.each(routes)(
    "AI that reads everything right: nothing wrong is trusted or shown, %s",
    async (route) => {
      const none = { paddle: [0, 0], tesseract: [0, 0] } as never;
      const mistakes = { "good-photo": none, "poor-photo": none };
      const setup = { route, ai: "one", right: 1, repeat: 0 } as const;
      const tally = await simulate(
        { ...setup, seeds: 1, part: { of: 6, at: 1 } },
        mistakes,
      );
      expect(tally).toMatchObject({
        wrong: { likely: 0, worth: 0 },
        trustedWrong: 0,
      });
      expect(tally.found).toBeGreaterThan(0);
    },
    300_000,
  );

  test("with the setting of the app, no point says Likely error", async () => {
    let all = emptyTally();
    for (const route of routes)
      all = add(
        all,
        await simulate(
          {
            ...{ route, ai: "one", right: 0.98, repeat: 0.3, likely: false },
            ...{ seeds: 1, part: { of: 10, at: 2 } },
          },
          measuredMistakes(),
        ),
      );
    expect(all.right.likely + all.wrong.likely).toBe(0);
    expect(all.right.worth).toBeGreaterThan(0);
  }, 300_000);
});
