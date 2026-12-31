import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { judge, nextFor, type ReadPage } from "@bill-check/core";
import { items } from "@bill-check/core/items";
import { aiPage, pageWithRows, type Plan } from "../readers/made-up-phone";
import {
  misread,
  ofAi,
  open,
  part,
  photos,
  says,
  withDoubts,
  type Kept,
  type Reply,
} from "./made-up-reading";

// S49 and S50: what is looked at again, on a made-up phone with the clock of the test. On this bill, row 3 costs
// 2 x 3.00 = 6.00, and so on.

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const looked = async (...what: Parameters<typeof open>) => {
  const bill = open(...what);
  expect(await bill.read()).toBe("done");
  await bill.look();
  return bill;
};
type Opened = Awaited<ReturnType<typeof looked>>;
/** Every request to read: which look, for what and why. */
const requests = (bill: Opened) =>
  bill.sent
    .filter(({ route }) => route === "read")
    .map(({ body: { look, want, why, firstForPage } }) =>
      [look, want, why, firstForPage ? "first" : "extra"]
        .filter(Boolean)
        .join(" "),
    );
const evidence = (bill: Opened) => {
  const { bill: record, pages } = bill.view();
  return judge(record, pages, items)!;
};
const amounts = (bill: Opened, page = 1) =>
  evidence(bill).seen![page - 1]!.rows.map(
    ({ figures: { amount } }) =>
      `${Number(amount!.value) / 100} ${amount!.trust}`,
  );

describe("S49 doubtful rows on a page that the phone read", () => {
  test("S49.3 nothing is doubtful: nothing is sent, not even a request for an allowance", async () => {
    const bill = await looked(photos(2));
    expect(bill.asks()).toEqual([]);
    expect(bill.shown.some(({ stage }) => stage === "looks")).toBe(false);
  });

  test("S49.2 exactly 40% doubtful: only a cut-out is sent, and it settles the rows", async () => {
    const bill = await looked(photos(1), {
      sees: withDoubts(5, 2, 4),
      replies: says([ofAi(part(1, 5))]),
    });
    expect(requests(bill)).toEqual(["check rows rows_disagree first"]);
    expect(amounts(bill)).toEqual(
      [2, 4, 6, 8, 10].map((n) => `${n} read_twice`),
    );
    expect(bill.page(1).results).toMatchObject({ O2: { ok: true } });
    expect(bill.page(1).crops).toHaveLength(1);
    expect(bill.results()).toEqual(["read"]);
  });

  test("S49.2 just above 40%: the whole page is sent", async () => {
    const bill = await looked(photos(1), {
      sees: withDoubts(7, 2, 4, 6),
      replies: says([ofAi(aiPage(1, 7))]),
    });
    expect(requests(bill)).toEqual(["first too_doubtful first"]);
    expect(bill.page(1).results).toMatchObject({ O3: { ok: true } });
  });

  test("S49.7 S49.10 the cut-out has the rows, their neighbours and the line with the headings", async () => {
    const bill = await looked(photos(1), {
      sees: withDoubts(12, 6),
      replies: says([ofAi(part(3, 9))]),
    });
    // Row n stands at 12 + 2n %, and the headings at 10 %.
    expect(bill.log).toContain("cut 10-11 18-31");
    expect(bill.page(1).crops![0]!.around).toHaveLength(7);
  });

  test("S49.11 the request names the items. No figure, and not that the readers differ", async () => {
    const bill = await looked(photos(1), {
      sees: withDoubts(5, 2),
      replies: says([ofAi(part(1, 5))]),
    });
    const { body } = bill.sent.at(-1)!;
    expect(body.items).toEqual(["Gauze Swab B"]);
    expect(Object.keys(body).sort()).toEqual([
      "firstForPage",
      "items",
      "jpeg",
      "kind",
      "look",
      "want",
      "why",
    ]);
  });

  test("S49.6 the first cut-out of a page uses its first reading, and one allowance covers all pages", async () => {
    const bill = await looked(photos(2), {
      sees: (reader, picture) =>
        withDoubts(5, picture === "photo 1" ? 2 : 3)(reader, picture, 1),
      replies: says([ofAi(part(1, 5))]),
    });
    expect(requests(bill)).toEqual([
      "check rows rows_disagree first",
      "check rows rows_disagree first",
    ]);
    expect(bill.asks().slice(0, 2)).toEqual(["sessions", "allowance"]);
    expect(bill.sent[1]!.body).toEqual({ totalPages: 2 });
    expect(bill.view().bill.looksUsed).toBe(0);
  });

  test("S53.3 it says how many are done", async () => {
    const bill = await looked(photos(2), {
      sees: withDoubts(5, 2, 3),
      replies: says([ofAi(part(1, 5))]),
    });
    expect(bill.shown.filter(({ stage }) => stage === "looks")).toEqual([
      { stage: "looks", done: 0, all: 4 },
      { stage: "looks", done: 0, all: 4 },
      { stage: "looks", done: 2, all: 4 },
    ]);
  });
});

describe("F5 Q4 an amount that both readers have wrong waits for AI", () => {
  /** Twelve rows and their total. Row 2 is 4.00, and both readers have 94.00. */
  const page = (...wrong: number[]) => withTotal("156.00", ...wrong);
  const withTotal = (total: string, ...wrong: number[]) => {
    const seen = misread(pageWithRows(1, 12), 2, ...wrong);
    const below = Math.max(...seen.words.map(({ top }) => top)) + 2;
    const word = (text: string, left: number, right: number) => ({
      ...{ text, left, right, top: below, bottom: below + 1 },
      ...{ score: null, bold: false },
    });
    return {
      ...seen,
      words: [...seen.words, word("Grand Total", 25, 35), word(total, 88, 94)],
    };
  };
  const row2 = (bill: Opened) => amounts(bill)[1];

  test("it goes with the cut-out of its page, and is corrected after that", async () => {
    const bill = open(photos(1), {
      sees: () => page(),
      replies: says([ofAi(part(1, 5))]),
    });
    await bill.read();
    expect(row2(bill)).toBe("94 read_once");
    await bill.look();
    expect(requests(bill)).toEqual(["check rows rows_disagree first"]);
    expect(row2(bill)).toBe("4 adds_up");
  });

  test("it begins to wait after that cut-out: one more look, and only one", async () => {
    // The first reader has row 12 wrong too. That hides row 2 until AI has settled it.
    const bill = await looked(photos(1), {
      sees: (reader) => (reader === "paddle" ? page(12) : page()),
      replies: says([ofAi(part(9, 12)), ofAi(part(1, 5))]),
    });
    expect(requests(bill)).toEqual([
      "check rows rows_disagree first",
      "check rows rows_disagree extra",
    ]);
    expect(bill.sent.at(-1)!.body.items).toEqual(["Gauze Swab B"]);
    expect(row2(bill)).toBe("4 adds_up");
    expect(evidence(bill).evidence.unsettled.size).toBe(0);
  });

  test("a cut-out that is read after that look: a row that only the look found stays the same row", async () => {
    const found = part(1, 5);
    const extra = { ...found.rows[2]!, text: "Oxygen Mask", serial: null };
    const look = { ...found, rows: found.rows.toSpliced(3, 0, extra) };
    const answers: Reply[] = [ofAi(part(9, 12)), "UNREADABLE", ofAi(look)];
    const bill = await looked(photos(1), {
      // Row 12 as above, and the readers also differ on the total.
      sees: (reader) => (reader === "paddle" ? page(12) : withTotal("306.00")),
      replies: says(answers, { extraLooks: 6 }),
    });
    expect(requests(bill)).toEqual([
      "check rows rows_disagree first",
      "check totals total_doubtful extra",
      "check rows rows_disagree extra",
      "again rows confirm extra",
    ]);
    const idOf = () =>
      evidence(bill).seen![0]!.rows.find(
        ({ text }) => text.value === "Oxygen Mask",
      )?.id;
    const before = idOf();
    expect(before).toBeDefined();
    // "Try again" has the totals read after all.
    answers.splice(
      0,
      1,
      ofAi({ ...part(1, 0), totals: { gross: "156.00" } }),
      ofAi(look),
    );
    bill.change(await bill.reading.forgetFailed());
    await bill.look();
    expect(bill.page(1).crops).toMatchObject([
      { want: "rows" },
      { want: "totals", page: { isBill: true } },
    ]);
    expect(idOf()).toBe(before);
  });

  test("AI does not see the amount: it is asked once, and nothing is corrected", async () => {
    const bill = await looked(photos(1), {
      sees: () => page(),
      replies: says([ofAi(part(1, 5, { amount: null }))]),
    });
    expect(requests(bill)).toHaveLength(1);
    expect(row2(bill)).toBe("94 read_once");
    expect(evidence(bill).findings).toEqual([]);
  });

  test("AI is busy: nothing is corrected, and no point rests on it", async () => {
    const bill = await looked(photos(1), {
      sees: () => page(),
      replies: says(["BUSY"]),
    });
    expect(row2(bill)).toBe("94 read_once");
    expect(evidence(bill).findings).toEqual([]);
    expect(evidence(bill).unconfirmed.length).toBeGreaterThan(0);
  });
});

describe("S50 when AI does not help", () => {
  const doubtful: Partial<Plan> = { sees: withDoubts(5, 2) };

  test.each(["BUSY", "DAILY_LIMIT", "COST_LIMIT", "lost"] as const)(
    "S50.2 %s: nothing is recorded, the result stands, and it is sent once more on Try again",
    async (how) => {
      const answers: Reply[] = [how];
      const bill = await looked(photos(1), {
        ...doubtful,
        replies: says(answers),
      });
      expect(bill.page(1).crops ?? []).toEqual([]);
      expect(bill.page(1).results.O2).toBeUndefined();
      expect(bill.view().bill.noHelp).not.toBeNull();
      expect(bill.view().bill.looksUsed).toBe(0);
      expect(bill.results()).toEqual(["read"]);
      answers[0] = ofAi(part(1, 5));
      bill.change({ noHelp: null });
      await bill.look();
      expect(amounts(bill)[1]).toBe("4 read_twice");
    },
  );

  test("S50.2 what is read before AI stops is kept, and only the rest is sent again", async () => {
    const answers: Reply[] = [ofAi(part(1, 5)), "BUSY"];
    const bill = await looked(photos(2), {
      ...doubtful,
      replies: says(answers),
    });
    expect(bill.page(1).crops).toHaveLength(1);
    expect(bill.page(2).crops ?? []).toEqual([]);
    const before = requests(bill).length;
    answers[0] = ofAi(part(1, 5));
    bill.change({ noHelp: null });
    await bill.look();
    expect(requests(bill)).toHaveLength(before + 1);
    expect(bill.asks().at(-1)).toBe("read 2.1");
  });

  test.each(["BAD_READING", "UNREADABLE"] as const)(
    "S50.3 %s: it failed, and is not sent again by itself",
    async (how) => {
      const bill = await looked(photos(1), {
        ...doubtful,
        replies: says([how]),
      });
      expect(requests(bill)).toHaveLength(how === "BAD_READING" ? 2 : 1);
      expect(bill.page(1).crops).toMatchObject([{ page: null }]);
      expect(bill.page(1).results.O2).toMatchObject({ ok: false });
      // Every row was seen, so the page itself is read.
      expect(bill.results()).toEqual(["read"]);
      const count = requests(bill).length;
      await bill.look();
      expect(requests(bill)).toHaveLength(count);
    },
  );

  test("S50.1 Try again sends what failed once more, and keeps what was read", async () => {
    const answers: Reply[] = ["UNREADABLE", ofAi(part(1, 5))];
    const bill = await looked(photos(2), {
      ...doubtful,
      replies: says(answers),
    });
    expect(bill.page(2).crops).toMatchObject([{ page: { isBill: true } }]);
    bill.change(await bill.reading.forgetFailed());
    await bill.look();
    expect(bill.asks().at(-1)).toBe("read 1.1");
    expect(requests(bill)).toHaveLength(3);
    expect(amounts(bill, 1)[1]).toBe("4 read_twice");
  });

  test("S50.4 an answer that is cut off: the rows in two halves, each an extra look", async () => {
    const bill = await looked(photos(1), {
      sees: withDoubts(12, 2, 10),
      replies: says(["PAGE_CUT_OFF", ofAi(part(1, 5)), ofAi(part(7, 12))]),
    });
    expect(requests(bill)).toEqual([
      "check rows rows_disagree first",
      "check rows rows_disagree extra",
      "check rows rows_disagree extra",
    ]);
    const items = bill.sent.slice(-2).map(({ body }) => body.items);
    expect(items).toEqual([["Gauze Swab B"], ["Gauze Swab J"]]);
    expect(amounts(bill)).not.toContain("disputed");
    expect(bill.page(1).results.O2).toMatchObject({ ok: true });
  });

  test("S50.4 a half that is cut off is not cut again", async () => {
    const bill = await looked(photos(3), {
      sees: withDoubts(12, 2, 3, 9, 10),
      replies: says(["PAGE_CUT_OFF"]),
    });
    // For each page: all rows, then two halves.
    expect(requests(bill)).toHaveLength(9);
    expect(bill.page(1).crops).toMatchObject([{ page: null }, { page: null }]);
  });

  test("S50.4 with fewer than two looks left, it failed", async () => {
    const bill = await looked(photos(1), {
      sees: withDoubts(12, 2, 10),
      replies: says(["PAGE_CUT_OFF"], { extraLooks: 1 }),
    });
    expect(requests(bill)).toHaveLength(1);
    expect(bill.page(1).crops).toMatchObject([{ page: null }]);
  });

  test("S50.5 no looks left: the rest stays as it is, without a word about AI", async () => {
    const bill = await looked(photos(2), {
      ...doubtful,
      replies: says([ofAi(part(1, 5)), "NO_LOOKS_LEFT"]),
    });
    const { bill: record } = bill.view();
    expect(record).toMatchObject({ noHelp: null });
    expect(record.looksUsed).toBe(record.extraLooks);
    expect(bill.page(2).crops ?? []).toEqual([]);
    expect(bill.results()).toEqual(["read", "read"]);
  });

  test("a token that has run out is renewed in between", async () => {
    const bill = await looked(photos(1), {
      ...doubtful,
      replies: says(["BAD_TOKEN", ofAi(part(1, 5))]),
    });
    expect(bill.asks()).toEqual([
      "sessions",
      "allowance",
      "read 1.1",
      "sessions",
      "allowance",
      "read 1.1",
    ]);
    expect(amounts(bill)[1]).toBe("4 read_twice");
  });

  test(
    "S50.1 a reload at any moment: every row is settled in the end, with one extra look at most",
    { timeout: 30_000 },
    async () => {
      const whole = await looked(photos(2), {
        ...doubtful,
        replies: says([ofAi(part(1, 5))]),
      });
      const kept = whole.saves();
      let reloads = 0;
      for (let at = 1; at < kept; at++) {
        const store: Kept = { bill: null, pages: [] };
        const plan = { ...doubtful, replies: says([ofAi(part(1, 5))]) };
        const first = open(photos(2), plan, store);
        if ((await first.read(at)) === "done") await first.look(at);
        const second = open(photos(2), plan, first.store);
        await second.read();
        await second.look();
        reloads++;
        expect(amounts(second as Opened, 1)[1], `save ${at}`).toBe(
          "4 read_twice",
        );
        expect(amounts(second as Opened, 2)[1], `save ${at}`).toBe(
          "4 read_twice",
        );
        expect(second.view().bill.looksUsed).toBeLessThanOrEqual(1);
      }
      expect(reloads).toBeGreaterThan(10);
    },
  );

  test("S50.8 stopped in the middle of a look: nothing comes after it", async () => {
    const bill = open(photos(1), {
      ...doubtful,
      replies: ({ route, body }, time) =>
        route === "read"
          ? "hang"
          : says([])({ route, body, token: null }, time),
    });
    await bill.read();
    const job = bill.look();
    await vi.advanceTimersByTimeAsync(100);
    expect(bill.running()).toContain("request");
    const saves = bill.saves();
    bill.work.stop();
    expect(await job).toBeNull();
    expect(bill.saves()).toBe(saves);
    expect(bill.running()).toEqual([]);
  });
});

describe("S49.12 after AI read the whole page", () => {
  // The phone cannot read it. AI has 2 x 4.00 = 18.00 in row 4, and the total of the bill says 8.00.
  const wrong = () => {
    const page = aiPage(1, 5, { totals: { gross: "30.00" } }) as ReadPage;
    page.rows[3]!.amount = "18.00";
    return page;
  };
  const plan: Partial<Plan> = { sees: () => ({ words: [], shape: 0.7 }) };

  test("one AI: a second look, and no third", async () => {
    const bill = await looked(photos(1), {
      ...plan,
      replies: says([ofAi(wrong()), ofAi(part(1, 5, { amount: null }))]),
    });
    expect(requests(bill)).toEqual([
      "first no_columns first",
      "check rows rows_disagree extra",
    ]);
    expect(bill.view().bill.looks).toMatchObject([
      { look: "check", state: "read", page: 1 },
    ]);
  });

  test("two AIs: when they differ, the first looks once more", async () => {
    const other = part(1, 5);
    other.rows[3]!.amount = "3.00";
    const bill = await looked(photos(1), {
      ...plan,
      replies: says([ofAi(wrong()), ofAi(other), ofAi(part(1, 5))], {
        secondReader: "other",
      }),
    });
    expect(requests(bill).at(-1)).toMatch(/^again rows/);
    expect(bill.view().bill.looks!.map(({ look }) => look)).toContain("again");
  });

  test("S50.1 S50.2 AI is busy: the mark that it was sent is gone", async () => {
    const bill = await looked(photos(1), {
      ...plan,
      replies: says([ofAi(wrong()), "BUSY"]),
    });
    expect(bill.view().bill.looks).toEqual([]);
    expect(bill.view().bill.noHelp).toMatchObject({ code: "BUSY" });
  });

  test("S50.3 a second look that failed has no third", async () => {
    const bill = await looked(photos(1), {
      ...plan,
      replies: says([ofAi(wrong()), "UNREADABLE"], { secondReader: "other" }),
    });
    expect(requests(bill)).toHaveLength(2);
    expect(bill.view().bill.looks).toMatchObject([{ state: "failed" }]);
  });

  test("S50.4 a second look that is cut off is sent in two halves", async () => {
    const page = wrong();
    page.rows[1]!.amount = "14.00";
    const bill = await looked(photos(1), {
      ...plan,
      replies: says(
        [ofAi(page), "PAGE_CUT_OFF", ofAi(part(1, 5)), ofAi(part(1, 5))],
        { extraLooks: 4 },
      ),
    });
    const looks = bill.view().bill.looks!;
    expect(looks.every(({ half, state }) => half && state === "read")).toBe(
      true,
    );
    expect(looks.length).toBeGreaterThanOrEqual(1);
  });
});

test("S49.4 a page is only read by nextReading, and a finished one asks for nothing", async () => {
  const bill = await looked(photos(1), {
    sees: withDoubts(5, 2),
    replies: says([ofAi(part(1, 5))]),
  });
  expect(nextFor(bill.view().bill, bill.page(1), 1)).toEqual({ do: "accept" });
});
