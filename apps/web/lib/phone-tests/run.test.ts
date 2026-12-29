import { describe, expect, test } from "vitest";
import { hasPhoneTests } from "./enabled.mts";
import { asText, speedReport } from "./results";
import {
  changes,
  middle,
  newRun,
  report,
  type Event,
  type Look,
  type Run,
  type TestId,
} from "./run";
import type { Speed } from "./speed";

const look = (now: Partial<Look> = {}): Look => ({
  screen: "upload",
  lost: false,
  files: 0,
  adding: false,
  pages: 0,
  finished: 0,
  read: 0,
  tools: false,
  busy: false,
  photoPages: 0,
  deviceMs: 0,
  timeouts: 0,
  ...now,
});
const opened = (at: number, now: Partial<Look> = {}): Event => ({
  at,
  is: "opened",
  look: look(now),
});
const run = (test: TestId, events: Event[], more: Partial<Run> = {}): Run => ({
  ...newRun(test, 0),
  events,
  ...more,
});
const passed = (of: Run) => report(of).marks.map(({ passed }) => passed);

test("S35 the live site never has the phone tests, whatever else is set", () => {
  expect(hasPhoneTests({ VERCEL_ENV: "production" })).toBe(false);
  expect(
    hasPhoneTests({ VERCEL_ENV: "production", BILL_CHECK_TEST_BUILD: "1" }),
  ).toBe(false);
  expect(hasPhoneTests({})).toBe(false);
  expect(hasPhoneTests({ VERCEL_ENV: "preview" })).toBe(true);
  expect(hasPhoneTests({ BILL_CHECK_TEST_BUILD: "1" })).toBe(true);
});

test("S35 a PDF bill: how long it took to open and to read, with no mark", () => {
  const read = look({ screen: "first_look", pages: 10, read: 10 });
  const events = [
    opened(0),
    ...changes(look(), look({ adding: true }), 1000),
    ...changes(look({ adding: true }), look({ files: 1 }), 1400),
    ...changes(
      look({ files: 1 }),
      look({ screen: "reading", busy: true }),
      5000,
    ),
    ...changes(look({ screen: "reading", busy: true }), read, 6200),
  ];
  const { lines, marks } = report(run("pdf", events));
  expect(marks).toEqual([]);
  expect(lines).toEqual(
    expect.arrayContaining([
      "Pages: a PDF that was chosen",
      "Opening and saving the PDF: 0.4 s",
      'From "Read my bill": 1.2 s',
      "Pages with something read: 10 of 10",
      "Read as a photo: 0, and stopped at 45 s: 0",
    ]),
  );
});

test("S35 what happened is found by comparing two moments", () => {
  expect(changes(null, look({ screen: "opening" }), 1)).toEqual([]);
  expect(changes(look({ screen: "opening" }), look(), 2)).toEqual([opened(2)]);
  const reading = look({ screen: "reading", busy: true, tools: true });
  expect(changes(look(), reading, 3)).toEqual([
    { at: 3, is: "screen", look: reading },
    { at: 3, is: "tools", done: false },
  ]);
  const one = look({
    ...reading,
    photoPages: 1,
    deviceMs: 9000.4,
    finished: 1,
  });
  expect(
    changes({ ...reading, tools: false }, { ...one, tools: false }, 4),
  ).toEqual([
    { at: 4, is: "page", ms: 9000, late: false },
    { at: 4, is: "finished", count: 1 },
  ]);
  const end = look({
    screen: "first_look",
    photoPages: 1,
    deviceMs: 9000.4,
    finished: 1,
  });
  expect(changes({ ...one, tools: false }, end, 5).map(({ is }) => is)).toEqual(
    ["screen", "result"],
  );
  // After a reload on the result, it is not a second result.
  expect(changes(null, end, 6).map(({ is }) => is)).toEqual(["opened"]);
});

test("S35 the middle of an even number of times is between two of them", () => {
  expect([middle([]), middle([3, 1, 2]), middle([4, 1, 2, 3])]).toEqual([
    null,
    2,
    2.5,
  ]);
});

/** A bill of so many pages, each read in this time. */
const bill = (times: number[], extra: Event[] = []): Event[] => {
  const end = times.reduce((sum, ms) => sum + ms, 1000);
  return [
    opened(0, { screen: "consent" }),
    { at: 1000, is: "screen", look: look({ screen: "reading" }) },
    ...times.map((ms, i): Event => ({
      at: 1001 + i,
      is: "page",
      ms,
      late: false,
    })),
    ...extra,
    {
      at: end,
      is: "result",
      look: look({
        screen: "first_look",
        pages: times.length,
        read: times.length,
        photoPages: times.length,
      }),
    },
  ];
};
const pages = (count: number, ms: number) => Array<number>(count).fill(ms);

describe("S35 each result stands next to its accepted mark", () => {
  test("S35.2 the photos are all there after a reload", () => {
    const ten = look({ files: 10 });
    const added: Event = { at: 5, is: "files", look: ten };
    expect(passed(run("camera", [opened(0), added, opened(9, ten)]))).toEqual([
      true,
      true,
    ]);
    expect(
      passed(run("camera", [opened(0), added, opened(9, { files: 9 })])),
    ).toEqual([true, false]);
    // The phone closed the tab, and the key was gone.
    expect(
      passed(
        run("camera", [
          opened(0),
          added,
          opened(9, { screen: "consent", lost: true }),
        ]),
      ),
    ).toEqual([true, false]);
    expect(passed(run("camera", [opened(0)]))).toEqual([false, null]);
  });

  test("S35.3 ten pages, ten minutes, and the time of a page", () => {
    expect(passed(run("ten", bill(pages(10, 20_000))))).toEqual([
      true,
      true,
      true,
      true,
    ]);
    expect(passed(run("ten", bill(pages(10, 24_001))))).toEqual([
      true,
      true,
      false,
      true,
    ]);
    // One page in ten is more than one in twenty.
    expect(passed(run("ten", bill([...pages(9, 20_000), 45_001])))).toEqual([
      true,
      true,
      true,
      false,
    ]);
    expect(passed(run("ten", bill(pages(10, 60_000))))).toEqual([
      true,
      true,
      false,
      false,
    ]);
    expect(passed(run("ten", bill(pages(10, 61_000))))).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect(passed(run("ten", bill(pages(9, 20_000))))[0]).toBe(false);
    // Stopped before the result: nothing is called passed.
    expect(passed(run("ten", [opened(0)]))).toEqual([null, null, null, null]);
  });

  test("S35.4 twenty pages without opening the page again", () => {
    expect(passed(run("twenty", bill(pages(20, 20_000))))).toEqual([
      true,
      true,
    ]);
    expect(
      passed(run("twenty", bill(pages(20, 20_000), [opened(5000)]))),
    ).toEqual([true, false]);
    expect(passed(run("twenty", [opened(0)]))).toEqual([null, null]);
  });

  test("S35.5 away for five minutes, with no page lost", () => {
    const away = (ms: number, before: number, after: number): Event[] => [
      opened(0),
      { at: 1000, is: "hidden", finished: before, busy: true },
      { at: 1000 + ms, is: "shown", finished: after, busy: true },
    ];
    expect(passed(run("away", away(300_000, 2, 3)))).toEqual([true, true]);
    expect(passed(run("away", away(299_000, 2, 3)))).toEqual([false, true]);
    expect(passed(run("away", away(300_000, 2, 1)))).toEqual([true, false]);
    // With nothing finished before, nothing could be lost.
    expect(passed(run("away", away(300_000, 0, 1)))).toEqual([true, null]);
    expect(passed(run("away", [opened(0)]))).toEqual([null, null]);
    // The phone closed the page meanwhile, and it opened again.
    const closed = [
      ...away(300_000, 2, 2).slice(0, 2),
      opened(400_000, { finished: 2 }),
    ];
    expect(passed(run("away", closed))).toEqual([true, true]);
  });

  test("S35.6 progress at least every ten seconds while the tools arrive", () => {
    const tools: Event[] = [
      { at: 1100, is: "tools", done: false },
      { at: 90_000, is: "tools", done: true },
    ];
    const slow = (ms: number, events = bill(pages(2, 9000), tools)) =>
      passed(run("slow", events, { quiet: { tools: ms, pages: 0 } }));
    expect(slow(9999)).toEqual([true]);
    expect(slow(10_001)).toEqual([false]);
    expect(slow(0, bill(pages(2, 9000)))).toEqual([null]);
  });

  test("S35.1 the speed with four threads counts, as the app reads, and one is only compared", () => {
    const speed = (threads: 1 | 4, ms: number): Speed => ({
      at: threads,
      threads,
      together: true,
      start: 2000,
      pages: pages(5, ms / 2).map((half) => ({
        paddle: half,
        tesseract: half,
        right: 27,
        lines: 27,
      })),
      memory: 512e6,
      tooSlow: false,
      problem: null,
    });
    expect(
      speedReport(speed(4, 24_000)).marks.map(({ passed }) => passed),
    ).toEqual([true, true]);
    expect(
      speedReport(speed(4, 46_000)).marks.map(({ passed }) => passed),
    ).toEqual([false, false]);
    expect(speedReport(speed(1, 46_000)).marks).toEqual([]);
    // A result from before the app read with both at once has no mark. Such a photo had no answers to compare with.
    const old: Speed = {
      ...speed(4, 46_000),
      together: false,
      pages: [
        {
          paddle: 30_000,
          tesseract: 9000,
          whole: 39_000,
          right: 21,
          lines: null,
        },
      ],
    };
    expect(speedReport(old).marks).toEqual([]);
    expect(speedReport(old).lines).toContain(
      "Page 1: 39.0 s (30.0 s and 9.0 s), 21 amounts that both readers saw alike",
    );
    const text = asText(
      {
        current: null,
        speed: [speed(4, 24_000), old],
        done: [run("ten", bill(pages(10, 20_000)), { at: 5 })],
      },
      ["Model: Made-up Phone"],
    );
    expect(text).toContain("Model: Made-up Phone");
    expect(text).toContain("## Speed, 4 threads, both readers at once\n");
    expect(text).toContain("## Speed, 4 threads, one reader after the other\n");
    expect(text).toContain(
      "PASSED S35.1: Middle page time at most 24 s: 24.0 s",
    );
    expect(text).toContain("Most memory, as the browser tells it: 512 MB");
    expect(text).toContain('From "Read my bill": 3 min 20 s');
  });

  test("S35.3 a bill of which nothing could be read has no result", () => {
    const events = bill([]).map((event) =>
      event.is === "result"
        ? { ...event, look: { ...event.look, screen: "nothing_read" as const } }
        : event,
    );
    expect(passed(run("ten", events))).toEqual([false, false, null, null]);
  });

  test("S35.3 a page that was stopped at the limit is late, whatever its time says", () => {
    const events = bill(pages(10, 20_000)).map((event, i) =>
      event.is === "page" && i === 3
        ? { ...event, ms: 45_000, late: true }
        : event,
    );
    expect(passed(run("ten", events))).toEqual([true, true, true, false]);
  });

  test("S35.5 a locked screen counts only while pages are read", () => {
    const events: Event[] = [
      opened(0),
      { at: 1000, is: "hidden", finished: 10, busy: false },
      { at: 400_000, is: "shown", finished: 10, busy: false },
    ];
    expect(passed(run("away", events))).toEqual([null, null]);
  });

  test("S35.1 a page that never ended is not passed, and not called untested", () => {
    const { marks } = speedReport({
      at: 1,
      threads: 4,
      together: true,
      start: 2000,
      pages: [],
      memory: null,
      tooSlow: true,
      problem: "It took longer than 3 minutes.",
    });
    expect(marks.map(({ passed }) => passed)).toEqual([false, false]);
  });
});
