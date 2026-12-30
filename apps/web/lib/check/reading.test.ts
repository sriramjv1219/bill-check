import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  newBill,
  statusOf,
  toBill,
  type BillRecord,
  type PageRecord,
} from "@bill-check/core";
import { items } from "@bill-check/core/items";
import { pageOf } from "@bill-check/core/made-up-page";
import {
  aiPage,
  madeUpPhone,
  pageWithRows,
  type Plan,
} from "../readers/made-up-phone";
import type { Now } from "../readers/run-bill";
import {
  createReading,
  hardPages,
  isAnyRead,
  type ReadingView,
} from "./reading";
import { Updated } from "./updated";
import { CannotOpen } from "./picture";
import type { BillFile } from "./vault";
import { createWork } from "./work";

// S21, S23 and S25 to S29, on a made-up phone with the clock of the test. The same is done in a real browser in e2e/.

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const linesOf = (page: PageRecord) =>
  toBill(newBill("r"), [page], items).pages[0]!.lines;

const seconds = (count: number) => count * 1000;
const minutes = (count: number) => seconds(count * 60);

/** Lets the time pass until the job has ended. Nothing really waits. */
async function finish<T>(job: Promise<T>): Promise<T> {
  let over = false;
  const end = () => void (over = true);
  job.then(end, end);
  for (let i = 0; !over; i++) {
    if (i > 5000) throw new Error("it never ends");
    await vi.advanceTimersByTimeAsync(1000);
  }
  return job;
}

/** What the phone has kept, so that a reload can bring it back. */
type Kept = { bill: BillRecord | null; pages: PageRecord[] };

/** A bill of these files: "photo", or a PDF such as "pdf of 3". Each file gets its place, from 1. */
function open(names: string[], changes: Partial<Plan> = {}, kept?: Kept) {
  const made = madeUpPhone(changes);
  const files = names.map((name, i): BillFile => ({
    place: i + 1,
    name: `${name} ${i + 1}`,
    type: name.startsWith("pdf") ? "application/pdf" : "image/webp",
    pages: Number(/of (\d+)/.exec(name)?.[1] ?? 1),
    password: name.includes("password"),
    small: null,
  }));
  let view: ReadingView | null = null;
  let saves = 0;
  let last = Date.now();
  const store: Kept = kept ?? { bill: null, pages: [] };
  const shown: Now[] = [];
  const asked: [string, boolean][] = [];
  const answers: (string | null)[] = [];
  /** Reading stops at this save, as if the tab was closed there. */
  let closeAt = Infinity;
  const work = createWork(() => void (last = Date.now()));
  const save = async (keep: () => void) => {
    keep();
    if (++saves === closeAt) work.stop();
  };
  const vault = {
    original: async (place: number) =>
      new TextEncoder().encode(files[place - 1]!.name),
  };
  const reading = createReading({
    vault: { original: (place: number) => vault.original(place) } as never,
    phone: made.phone,
    work,
    files: () => files,
    view: () => view,
    show(changes) {
      view = { ...view!, ...changes };
      if (changes.now) shown.push(changes.now);
    },
    keepPage: (page) =>
      save(() => {
        const others = store.pages.filter(
          ({ file, at }) => file !== page.file || at !== page.at,
        );
        store.pages = [...others, structuredClone(page)];
      }),
    keepBill: (bill) => save(() => (store.bill = structuredClone(bill))),
    ask: async (name, wrong) => {
      asked.push([name, wrong]);
      return answers.shift() ?? null;
    },
    opened: () => {},
  });
  /** "Read my bill", or carrying on after a reload. It does not let the time pass. */
  const start = async () => {
    view ??= store.bill
      ? await reading.comeBack(store.bill, store.pages)
      : await reading.begin();
    store.bill ??= view.bill; // the check does this when it opens the reading screen
    return reading.run();
  };
  return {
    ...made,
    vault,
    reading,
    start,
    work,
    store,
    shown,
    asked,
    answers,
    files,
    view: () => view!,
    /** Reads until the end, or until this save. */
    read(until = Infinity) {
      closeAt = until;
      return finish(start());
    },
    change: (bill: Partial<BillRecord>) =>
      (view = { ...view!, bill: { ...view!.bill, ...bill } }),
    saves: () => saves,
    idleFor: () => Date.now() - last,
    /** What became of each page. */
    results: () =>
      view!.pages.map((page, i) => statusOf(view!.bill, page, i + 1)),
    page: (number: number) => view!.pages[number - 1]!,
    /** The routes that were called, and for which page. */
    asks: () =>
      made.log
        .filter((line) => line.startsWith("send"))
        .map((line) => line.slice(5)),
  };
}

const read = async (...what: Parameters<typeof open>) => {
  const bill = open(...what);
  await bill.read();
  return bill;
};
const photos = (count: number) => Array<string>(count).fill("photo");
const crash = () => "crash" as const;
/** A photo without row 2. */
const withoutRow2 = () => {
  const page = pageWithRows(1, 3);
  const { top } = page.words.find(({ text }) => text === "2.00")!;
  return { ...page, words: page.words.filter((word) => word.top !== top + 2) };
};
const noColumns = () => ({ words: [], shape: 0.7 });
const session = ["sessions", "allowance"];

describe("the phone reads what it can by itself", () => {
  test("S19.5 S25.5 S25.7 a PDF with text needs no reader and no server", async () => {
    const bill = await read(["pdf of 2"], { download: "works" });
    expect(bill.results()).toEqual(["read", "read"]);
    expect(bill.log).toEqual([
      "open pdf of 2 1",
      "text pdf of 2 1 1",
      "text pdf of 2 1 2",
    ]);
    expect(linesOf(bill.page(1))[0]).toMatchObject({
      text: "Gauze Swab A",
      qtyMilli: 2000,
      ratePaise: 100,
      amountPaise: 200,
      notClear: [],
    });
  });

  test("S20.3 a scan inside a PDF is read as a photo, and the page beside it is not", async () => {
    const bill = await read(["pdf of 2"], {
      text: (_, page) => ({ real: page === 1, ...pageWithRows(1, 3) }),
    });
    expect(bill.results()).toEqual(["read", "read"]);
    expect(bill.view().pages.map(({ handledAs }) => handledAs)).toEqual([
      "pdf",
      "photo",
    ]);
    expect(bill.log.filter((line) => /^(paddle|tesseract)/.test(line))).toEqual(
      ["paddle pdf of 2 1 2", "tesseract pdf of 2 1 2"],
    );
  });

  test("S22.1 S25.5 both readers work at once, and nothing is sent", async () => {
    const bill = await read(photos(2), { readerTakes: 4000 });
    expect(bill.log).toEqual([
      "start paddle",
      "start tesseract",
      "paddle photo 1",
      "tesseract photo 1",
      "paddle photo 2",
      "tesseract photo 2",
      "stop paddle",
      "stop tesseract",
    ]);
    expect(bill.view().bill).toMatchObject({ deviceMs: 8000, photoPages: 2 });
  });

  test("S22.2 after a page that is turned, the second reader reads it once more, the right way", async () => {
    const bill = await read(photos(2), {
      readerTakes: 4000,
      turn: (picture) => (picture === "photo 1" ? 90 : 0),
      // Read as it lies, the page gives nonsense. That must not stay.
      sees: (name, _, time) =>
        name === "tesseract" && time === 1
          ? pageWithRows(7, 9)
          : pageWithRows(1, 3),
    });
    expect(bill.log.filter((line) => line.startsWith("tesseract"))).toEqual([
      "tesseract photo 1",
      "tesseract photo 1 turned 90",
      "tesseract photo 2",
    ]);
    const [page] = bill.store.pages;
    expect(page!.pose).toMatchObject({ turn: 90 });
    expect(page!.tesseract!.words).toEqual(pageWithRows(1, 3).words);
  });

  test("S22.1 the second reader is not kept before the first one tells how the page lies", async () => {
    const plan: Partial<Plan> = {
      readerTakes: (name) => (name === "paddle" ? 20_000 : 1000),
    };
    const bill = open(photos(1), plan);
    const job = bill.start();
    await vi.advanceTimersByTimeAsync(seconds(10));
    expect(bill.store.pages[0]).toMatchObject({
      paddle: null,
      tesseract: null,
    });
    await finish(job);
    expect(bill.view().bill.deviceMs).toBe(20_000);
    expect(bill.results()).toEqual(["read"]);
  });

  test.each([
    ["does not end in time", "hang"],
    ["breaks after that", "crash"],
  ] as const)(
    "S22.1 S23.1 what the second reader has read is kept if the first one %s",
    async (_, how) => {
      const bill = await read(photos(1), {
        readerTakes: (name) => (name === "paddle" ? 20_000 : 1000),
        sees: (name) => (name === "paddle" ? how : pageWithRows(1, 3)),
        replies: () => "BUSY",
      });
      const page = bill.page(1);
      expect(page).toMatchObject({ paddle: null });
      expect(page.tesseract!.words).toEqual(pageWithRows(1, 3).words);
      expect(linesOf(page)).toHaveLength(3);
      // One reader alone makes nothing sure.
      for (const { notClear } of linesOf(page))
        expect(notClear).toContain("amount");
      expect(bill.running()).toEqual([]);
    },
  );

  test("S22.1 a second reader that is not done by then is not waited for", async () => {
    const bill = await read(photos(1), {
      readerTakes: (name) => (name === "paddle" ? 1000 : 20_000),
      sees: (name) => (name === "paddle" ? "crash" : pageWithRows(1, 3)),
      replies: () => "BUSY",
    });
    expect(bill.page(1)).toMatchObject({ paddle: null, tesseract: null });
  });

  test("S22.1 the first reader uses the threads that the browser allows", async () => {
    const bill = await read(photos(1), { threads: 4 });
    expect(bill.log.slice(0, 2)).toEqual([
      "start paddle x4",
      "start tesseract",
    ]);
  });

  test.each(["crash", "hang"] as const)(
    "S22.1 if the first reader does not start with 4 threads (%s), it starts with 1",
    async (how) => {
      const bill = await read(photos(11), {
        threads: 4,
        starts: (_, threads) => (threads > 1 ? how : "ready"),
      });
      const starts = bill.log.filter((line) => line.startsWith("start paddle"));
      // It is not tried again when the readers are started anew after 10 pages.
      expect(starts).toEqual([
        "start paddle x4",
        "start paddle",
        "start paddle",
      ]);
      expect(bill.results()).toEqual(Array(11).fill("read"));
      expect(bill.view().bill.deviceUnfit).toBeNull();
      expect(bill.running()).toEqual([]);
    },
  );

  test("S22.8 after a reader broke while it read, the next page is read with 1 thread", async () => {
    const bill = await read(photos(2), {
      threads: 4,
      sees: (name, picture) =>
        name === "paddle" && picture === "photo 1"
          ? "crash"
          : pageWithRows(1, 3),
    });
    expect(bill.log.filter((line) => line.startsWith("start paddle"))).toEqual([
      "start paddle x4",
      "start paddle",
    ]);
  });

  test("S22.8 the readers are started again after 10 pages", async () => {
    const bill = await read(photos(11));
    expect(bill.log.filter((line) => line === "start paddle")).toHaveLength(2);
    expect(bill.log.indexOf("stop tesseract")).toBeGreaterThan(
      bill.log.indexOf("tesseract photo 10"),
    );
    expect(bill.log.indexOf("stop tesseract")).toBeLessThan(
      bill.log.indexOf("paddle photo 11"),
    );
  });

  test("S16.5 a protected PDF is asked about once, and a wrong password again", async () => {
    const bill = open(["pdf password secret7 of 2"]);
    bill.answers.push("wrong", "secret7");
    await bill.read();
    expect(bill.asked).toEqual([
      ["pdf password secret7 of 2 1", false],
      ["pdf password secret7 of 2 1", true],
    ]);
    expect(bill.results()).toEqual(["read", "read"]);
    expect(JSON.stringify(bill.store)).not.toContain("secret7");
  });

  test("S16.5 without the password, the pages of that PDF are not read, and the others are", async () => {
    const bill = await read(["pdf password secret7", "photo"]);
    expect(bill.results()).toEqual(["failed", "read"]);
    expect(bill.sent).toEqual([]);
  });

  test("S16.5 who goes on without a protected PDF is asked once, not for each page", async () => {
    const bill = await read(["pdf password secret7 of 3", "photo"]);
    expect(bill.asked).toHaveLength(1);
    expect(bill.results()).toEqual(["failed", "failed", "failed", "read"]);
  });

  test("S24.4 the screen is asked to stay on only while pages are read", async () => {
    const bill = open(photos(1), { readerTakes: 10_000 });
    const done = bill.start();
    await vi.advanceTimersByTimeAsync(5000);
    expect(bill.awake()).toBe(1);
    await finish(done);
    expect(bill.awake()).toBe(0);
  });

  test("S29.5 a page with text but no amount counts as read, with nothing on it", async () => {
    const bill = await read(["pdf of 1"], {
      text: () => ({
        ...pageWithRows(1, 1),
        real: true,
        words: pageWithRows(1, 1).words.slice(0, 1),
      }),
      replies: () => "BUSY",
    });
    expect(bill.sent.length).toBe(0);
    expect(bill.results()).toEqual(["read"]);
    expect(linesOf(bill.page(1))).toEqual([]);
  });
});

describe("S21 getting the reading tools", () => {
  test("S21.2 the real progress is shown, then the page", async () => {
    const { shown } = await read(photos(1), { download: "works" });
    expect(shown).toEqual([
      { stage: "tools", share: 0 },
      { stage: "tools", share: 0.6 },
      { stage: "device", page: 1, longer: false },
    ]);
  });

  test.each(["data_saver", "slow_network"] as const)(
    "S21.4 with %s nothing is downloaded, and AI helps",
    async (saves) => {
      const bill = await read(photos(1), { download: "works", saves });
      expect(bill.log).not.toContain("download");
      expect(bill.asks()).toEqual([...session, "read 1.1"]);
      expect(bill.sent.at(-1)!.body).toMatchObject({ why: "device_unfit" });
      expect(bill.results()).toEqual(["read"]);
    },
  );

  test("S21.4 a download that turns out to be slow is given up", async () => {
    const bill = await read(photos(1), { download: "slow_network" });
    expect(bill.view().bill.deviceUnfit).toBe("slow_network");
    expect(bill.asks()).toContain("read 1.1");
  });

  const savesData = {
    download: "works",
    saves: "data_saver",
    replies: () => ({ code: "BUSY", retryAfterSeconds: 3600 }),
  } as const;

  test("S21.5 without AI the family is asked, and can download", async () => {
    const bill = open(photos(1), savesData);
    expect(await bill.read()).toBe("download");
    expect(bill.view().now).toEqual({ stage: "download" });
    bill.change({ download: "agreed", deviceUnfit: null });
    expect(await bill.read()).toBe("done");
    expect(bill.log).toContain("download");
    expect(bill.results()).toEqual(["read"]);
  });

  test("S21.5 or go on without it", async () => {
    const bill = open(["photo", "pdf of 1"], savesData);
    expect(await bill.read()).toBe("download");
    bill.change({ download: "declined" });
    expect(await bill.read()).toBe("done");
    expect(bill.log).not.toContain("download");
    expect(bill.results()).toEqual(["not_sent", "read"]);
  });

  test("S21.6 tools that are here already are used, also with data-saver", async () => {
    const bill = await read(photos(1), { saves: "data_saver" });
    expect(bill.results()).toEqual(["read"]);
    expect(bill.sent).toEqual([]);
  });

  test.each(["no_wasm", "low_memory"] as const)(
    "S21.7 with %s they are never downloaded",
    async (lacks) => {
      const bill = open(photos(1), { download: "works", lacks });
      await bill.reading.prepare();
      await bill.read();
      expect(bill.log).not.toContain("download");
      expect(bill.sent.at(-1)!.body).toMatchObject({ why: "device_unfit" });
    },
  );

  test("S21.1 the download begins with the first photo, and not for a PDF", async () => {
    const pdf = open(["pdf of 1"], { download: "works" });
    await pdf.reading.prepare();
    expect(pdf.log).toEqual([]);
    const photo = open(["pdf of 1", "photo"], { download: "works" });
    await finish(photo.reading.prepare());
    expect(photo.log).toEqual(["download"]);
  });
});

describe("S23 the wait has an end", () => {
  test("S23.1 a page that takes 45 seconds goes to AI, and the next is tried again", async () => {
    const bill = await read(photos(2), {
      sees: (reader, picture) =>
        reader === "tesseract" && picture === "photo 1"
          ? "hang"
          : pageWithRows(1, 3),
    });
    expect(bill.view().bill).toMatchObject({
      timeouts: 1,
      photoPages: 2,
    });
    expect(bill.view().bill.deviceMs / 1000).toBeCloseTo(45, 1);
    expect(bill.page(1)).toMatchObject({
      paddle: { shape: 0.7 }, // what was finished is kept
      tesseract: null,
      results: { O1: { ok: false, why: "reader_failed" }, O3: { ok: true } },
    });
    expect(bill.page(2).results).toEqual({ O1: { ok: true, why: null } });
    expect(bill.asks()).toEqual([...session, "read 1.1"]);
  });

  test("S23.2 after two slow pages, the rest goes to AI", async () => {
    const bill = await read(photos(4), { sees: () => "hang" });
    expect(bill.log.filter((line) => line.startsWith("paddle"))).toEqual([
      "paddle photo 1",
      "paddle photo 2",
    ]);
    const reads = bill.sent.filter(({ route }) => route === "read");
    expect(reads.map(({ body }) => body.why)).toEqual([
      "reader_failed",
      "reader_failed",
      "too_slow",
      "too_slow",
    ]);
  });

  test("S23.3 with 30 seconds a page and 12 pages, the phone reads 8 and AI the other 4", async () => {
    const bill = await read(photos(12), { readerTakes: seconds(30) });
    expect(bill.log.filter((line) => line.startsWith("paddle"))).toHaveLength(
      8,
    );
    expect(bill.asks()).toEqual([
      ...session,
      "read 9.1",
      "read 10.1",
      "read 11.1",
      "read 12.1",
    ]);
    expect(bill.sent[1]!.body).toEqual({ totalPages: 4 });
    expect(bill.shown.at(-1)).toEqual({
      stage: "help",
      pages: [9, 10, 11, 12],
    });
  });

  test("S23.4 without AI the phone reads on, and says that it takes longer", async () => {
    const bill = await read(photos(10), {
      readerTakes: seconds(30),
      replies: () => ({ code: "BUSY", retryAfterSeconds: 3600 }),
    });
    expect(bill.results()).toEqual(Array(10).fill("read"));
    expect(bill.shown.slice(-2)).toEqual([
      { stage: "device", page: 9, longer: true },
      { stage: "device", page: 10, longer: true },
    ]);
  });

  test("S23.4 S23.5 the family can stop, and read the rest later", async () => {
    const bill = open(photos(3), { readerTakes: seconds(10) });
    const job = bill.start();
    await vi.advanceTimersByTimeAsync(seconds(12));
    bill.work.stop();
    expect(await job).toBeNull();
    expect(bill.running()).toEqual([]);
    await bill.reading.leaveRest();
    expect(bill.results()).toEqual(["read", "stopped", "stopped"]);
    const before = bill.log.length;
    await bill.reading.takeRest();
    await bill.read();
    expect(bill.results()).toEqual(["read", "read", "read"]);
    expect(bill.log.slice(before)).not.toContain("paddle photo 1");
  });

  test("S23.6 the time in which the phone slept does not count", async () => {
    const bill = open(photos(1), { readerTakes: seconds(20) });
    const job = bill.start();
    await vi.advanceTimersByTimeAsync(seconds(5));
    vi.setSystemTime(Date.now() + minutes(10));
    await finish(job);
    expect(bill.view().bill).toMatchObject({ timeouts: 0 });
    expect(bill.view().bill.deviceMs).toBeLessThanOrEqual(seconds(40));
    expect(bill.results()).toEqual(["read"]);
  });
});

describe("S25.4 S25.6 each fallback, why it was used, and that the check goes on", () => {
  const anyPhoto: Partial<Plan> = { text: () => ({ real: false }) };
  const broken: Partial<Plan>["text"] = () => ({
    real: true,
    ...withoutRow2(),
  });
  const noAi = () => ({ code: "BUSY" as const, retryAfterSeconds: 3600 });

  test.each<
    [string, string, Partial<Plan>, Record<string, unknown>, string[], string]
  >([
    [
      "a PDF page without columns: AI reads its text",
      "pdf of 1",
      {
        text: () => ({
          ...pageOf([
            { name: "Something", mrp: "77.00" },
            { name: "Another", qty: "12.50" },
          ]),
          real: true,
        }),
        replies: ({ route }) =>
          route === "read"
            ? { page: aiPage(1, 3, { pdfCheck: "passed" }) }
            : { token: "t", extraLooks: 2 },
      },
      { P1: { ok: false, why: "no_columns" }, P2: { ok: true, why: null } },
      ["no_columns"],
      "read",
    ],
    [
      "an incomplete PDF page: AI reads its text",
      "pdf of 1",
      { text: broken },
      { P1: { ok: false, why: "incomplete_text" } },
      ["incomplete_text"],
      "read",
    ],
    [
      "PDF rules that crash: AI reads its text",
      "pdf of 1",
      {
        text: () => ({
          real: true,
          shape: 0.7,
          words: pageWithRows(1, 3).words.map((word) => ({
            ...word,
            get bold(): never {
              throw new Error("a mistake in the rules");
            },
          })),
        }),
      },
      { P1: { ok: false, why: "pdf_failed" }, P2: { ok: false } },
      ["pdf_failed"],
      "read",
    ],
    [
      "pdf.js without an answer: read as a photo",
      "pdf of 1",
      { text: () => "hang" },
      { P1: { ok: false, why: null }, O1: { ok: true, why: null } },
      [],
      "read",
    ],
    [
      "pdf.js with an error: read as a photo",
      "pdf of 1",
      { text: crash },
      { P1: { ok: false, why: null }, O1: { ok: true, why: null } },
      [],
      "read",
    ],
    [
      "a reader that does not start: AI reads the photo",
      "photo",
      { starts: (name) => (name === "tesseract" ? "hang" : "ready") },
      { O3: { ok: true, why: null } },
      ["device_unfit"],
      "read",
    ],
    [
      "PaddleOCR crashes",
      "photo",
      { sees: (name) => (name === "paddle" ? "crash" : pageWithRows(1, 3)) },
      { O1: { ok: false, why: "reader_failed" }, O3: { ok: true, why: null } },
      ["reader_failed"],
      "read",
    ],
    [
      "tesseract.js crashes",
      "photo",
      { sees: (name) => (name === "tesseract" ? "crash" : pageWithRows(1, 3)) },
      { O1: { ok: false, why: "reader_failed" }, O3: { ok: true, why: null } },
      ["reader_failed"],
      "read",
    ],
    [
      "both readers find no columns",
      "photo",
      { sees: noColumns },
      { O1: { ok: false, why: "no_columns" }, O3: { ok: true, why: null } },
      ["no_columns"],
      "read",
    ],
    [
      "a row is missing in the photo",
      "photo",
      { sees: withoutRow2 },
      { O3: { ok: true, why: null } },
      ["missing_rows"],
      "read",
    ],
    [
      "a row is missing in the photo, and there is no AI",
      "photo",
      { sees: withoutRow2, replies: noAi },
      {},
      ["missing_rows"],
      "partly",
    ],
    [
      "a missing tool file, and there is no AI",
      "photo",
      { download: "load_failed", replies: noAi },
      {},
      ["device_unfit"],
      "not_sent",
    ],
  ])("%s", async (_, file, plan, results, whys, status) => {
    const bill = await read([file], { ...anyPhoto, ...plan });
    const page = bill.page(1);
    expect(page.results).toMatchObject(results);
    if (whys.length) expect(page.aiWhy).toEqual(whys);
    expect(bill.results()).toEqual([status]);
    expect(bill.running()).toEqual([]);
    // The record of how it was read holds no text of the bill.
    expect(JSON.stringify([page.results, page.aiWhy])).not.toContain("Gauze");
  });

  test("AI cannot read the text of a PDF page either: it is read as a photo", async () => {
    const bill = await read(["pdf of 1"], {
      text: broken,
      replies: ({ route, body }) =>
        route === "read"
          ? { page: aiPage(1, 3, { pdfCheck: "failed" }) }
          : route === "sessions"
            ? { token: "t" }
            : { extraLooks: 2, pages: body.totalPages },
    });
    expect(bill.page(1)).toMatchObject({
      handledAs: "photo",
      results: { P2: { ok: false }, O1: { ok: true } },
      ai: null,
    });
    expect(bill.asks()).toEqual([...session, "read 1.1"]);
    // Only the text and its places are sent.
    expect(bill.sent[2]!.body).toMatchObject({
      kind: "text",
      firstForPage: true,
      pieces: expect.arrayContaining([
        { n: 0, text: "#", x: expect.any(Number), y: expect.any(Number) },
      ]),
    });
  });

  test("a picture that is too large to send is made smaller", async () => {
    const bill = await read(photos(1), {
      lacks: "no_wasm",
      sendSize: (height) => (height > 1600 ? 3 * 1024 * 1024 : 100),
    });
    expect(bill.results()).toEqual(["read"]);
    expect((bill.sent[2]!.body.jpeg as string).length).toBe(136);
  });
});

/** AI is needed for every photo, because this phone cannot read. */
const withAi = (
  answer: (time: number, page: number) => ReturnType<Plan["replies"]>,
): Partial<Plan> => ({
  lacks: "no_wasm",
  replies: ({ route, body, about }, time) =>
    route === "sessions"
      ? { token: `t${time}`, expiresAt: "" }
      : route === "allowance"
        ? { pages: body.totalPages, extraLooks: 2 }
        : answer(time, about!.file),
});
const good = { page: aiPage(1, 3) };

describe("S26 a result, also when AI cannot help", () => {
  test.each([
    ["DAILY_LIMIT", 3600],
    ["MONTHLY_LIMIT", 7200],
    ["COST_LIMIT", 3600],
  ] as const)("S26.1 %s", async (code, retryAfterSeconds) => {
    const bill = open(["photo", "pdf of 1"], {
      lacks: "no_wasm",
      replies: ({ route }) =>
        route === "sessions"
          ? { token: "t", expiresAt: "" }
          : { code, retryAfterSeconds },
    });
    expect(await bill.read()).toBe("done");
    expect(bill.results()).toEqual(["not_sent", "read"]);
    const { noHelp } = bill.view().bill;
    expect(noHelp?.code).toBe(code);
    expect(noHelp!.from! - Date.now()).toBeGreaterThan(
      (retryAfterSeconds - 60) * 1000,
    );
  });

  test("S26.2 busy: again after 2 and 6 seconds, then without AI", async () => {
    const times: number[] = [];
    const bill = await read(
      photos(1),
      withAi(() => {
        times.push(Date.now());
        return "BUSY";
      }),
    );
    expect(times.map((time) => Math.round((time - times[0]!) / 1000))).toEqual([
      0, 2, 8,
    ]);
    expect(bill.results()).toEqual(["not_sent"]);
    expect(bill.view().bill.noHelp).toMatchObject({ code: "BUSY", from: null });
    // The look was given back.
    expect(bill.page(1).asked).toBe(false);
  });

  test("S26.2 busy once: the answer is used", async () => {
    const bill = await read(
      photos(1),
      withAi((time) => (time === 1 ? "BUSY" : good)),
    );
    expect(bill.results()).toEqual(["read"]);
  });

  test("S26.3 without a signal, the phone reads on and nothing is said", async () => {
    const bill = open(photos(2), { online: false });
    expect(await bill.read()).toBe("done");
    expect(bill.results()).toEqual(["read", "read"]);
  });

  test("S26.4 S28.4 the signal drops: only the waiting page is sent again, and the wait is idle time", async () => {
    const bill = open(
      photos(2),
      withAi((_, page) => {
        if (page === 2 && bill.plan.online) {
          bill.plan.online = false;
          return "lost";
        }
        return good;
      }),
    );
    expect(await bill.read()).toBe("signal");
    expect(bill.view().now).toEqual({ stage: "signal", pages: [2] });
    expect(bill.results()).toEqual(["read", null]);
    await vi.advanceTimersByTimeAsync(minutes(20));
    expect(bill.idleFor()).toBeGreaterThanOrEqual(minutes(20));
    bill.plan.online = true;
    bill.plan.replies = withAi(() => good).replies!;
    const before = bill.asks().length;
    expect(await bill.read()).toBe("done");
    expect(bill.asks().slice(before)).toEqual(["read 2.1"]);
    expect(bill.results()).toEqual(["read", "read"]);
  });

  test("S26.5 a limit in the middle: what AI has answered is used", async () => {
    const bill = await read(
      photos(3),
      withAi((_, page) => (page === 1 ? good : "COST_LIMIT")),
    );
    expect(bill.results()).toEqual(["read", "not_sent", "not_sent"]);
    expect(bill.asks()).toEqual([...session, "read 1.1", "read 2.1"]);
  });

  test("S26.6 more pages are refused: those that were granted are still read", async () => {
    const bill = open(["photo", "photo"], {
      ...withAi(() => good),
      replies: (request, time) =>
        request.route === "allowance" && request.body.totalPages !== 1
          ? { code: "DAILY_LIMIT", retryAfterSeconds: 3600 }
          : withAi(() => good).replies!(request, time),
    });
    await bill.reading.begin();
    const started = await bill.reading.begin();
    const [first, second] = started.pages;
    bill.store.bill = {
      ...started.bill,
      token: "t1",
      pagesReserved: 1,
      extraLooks: 2,
    };
    bill.store.pages = [{ ...first!, reserved: true }, second!];
    await bill.read();
    expect(bill.results()).toEqual(["read", "not_sent"]);
    expect(bill.view().bill.noHelp).toMatchObject({ all: false });
  });

  test("S26.7 an old token is replaced once, and the bill stays", async () => {
    const bill = open(photos(1), {
      ...withAi(() => good),
      replies: (request, time) =>
        request.route === "read" && request.token === "t1"
          ? "BAD_TOKEN"
          : withAi(() => good).replies!(request, time),
    });
    await bill.read();
    expect(bill.asks()).toEqual([
      ...session,
      "read 1.1",
      ...session,
      "read 1.1",
    ]);
    expect(bill.results()).toEqual(["read"]);
    expect(bill.view().bill).toMatchObject({ token: "t2", looksUsed: 0 });
  });

  test("S26.7 a token that is never accepted does not end in a loop", async () => {
    const bill = await read(
      photos(1),
      withAi(() => "BAD_TOKEN"),
    );
    expect(bill.asks().filter((what) => what === "sessions")).toHaveLength(2);
    expect(bill.results()).toEqual(["not_sent"]);
  });

  test.each([
    ["a bad answer", "BAD_READING"],
    ["an answer that is no page", { page: { rows: "many" } }],
    ["no answer in time", "hang"],
  ] as const)(
    "S26.8 %s: asked once more, then the phone's result",
    async (_, reply) => {
      const bill = await read(photos(1), {
        ...withAi(() => reply),
        lacks: null,
        sees: withoutRow2,
      });
      expect(bill.asks()).toEqual([...session, "read 1.1", "read 1.1"]);
      expect(bill.page(1).results.O3).toEqual({
        ok: false,
        why: null,
        error: "BAD_READING",
      });
      expect(bill.results()).toEqual(["partly"]);
      expect(bill.running()).toEqual([]);
    },
  );

  test("S26.9 a long page is read in two halves, and each row is kept once", async () => {
    const bill = await read(photos(1), {
      lacks: "no_wasm",
      replies: ({ route, body, about }) =>
        route === "sessions"
          ? { token: "t", expiresAt: "" }
          : route === "allowance"
            ? { pages: body.totalPages, extraLooks: 2 }
            : !about!.half
              ? "PAGE_CUT_OFF"
              : { page: about!.half === 1 ? aiPage(1, 6) : aiPage(4, 9) },
    });
    expect(bill.asks()).toEqual([
      ...session,
      "read 1.1",
      "read 1.1 half 1",
      "read 1.1 half 2",
    ]);
    expect(linesOf(bill.page(1)).map(({ amountPaise }) => amountPaise)).toEqual(
      [2, 4, 6, 8, 10, 12, 14, 16, 18].map((rupees) => rupees * 100),
    );
    expect(bill.sent.map(({ body }) => body.firstForPage)).toEqual([
      undefined,
      undefined,
      true,
      false,
      false,
    ]);
  });

  test("S26.9 without a shared row nobody can tell, so the page is not read", async () => {
    const bill = await read(photos(1), {
      lacks: "no_wasm",
      replies: ({ route, about }) =>
        route !== "read"
          ? { token: "t", extraLooks: 2 }
          : !about!.half
            ? "PAGE_CUT_OFF"
            : { page: about!.half === 1 ? aiPage(1, 3) : aiPage(5, 9) },
    });
    expect(bill.results()).toEqual(["failed"]);
  });

  test("S26.9 a half that is no bill does not make the page count as read", async () => {
    const bill = await read(photos(1), {
      sees: () => noColumns(),
      replies: ({ route, about }) =>
        route !== "read"
          ? { token: "t", extraLooks: 9 }
          : !about!.half
            ? "PAGE_CUT_OFF"
            : about!.half === 1
              ? { page: aiPage(1, 6) }
              : "NOT_A_BILL",
    });
    expect(bill.results()).toEqual(["failed"]);
  });

  test("S25.4 a picture that cannot be prepared for AI fails alone, and the others are read", async () => {
    const bill = open(photos(2), { lacks: "no_wasm" });
    const { toSend } = bill.phone;
    let pictures = 0;
    bill.phone.toSend = async (...what) => {
      // Every size of the first page.
      if (++pictures <= 3) throw new CannotOpen();
      return toSend(...what);
    };
    await bill.read();
    expect(bill.results()).toEqual(["failed", "read"]);
  });

  test("S25.4 a phone without memory for the large picture sends a smaller one", async () => {
    const bill = open(photos(1), { lacks: "no_wasm" });
    const { toSend } = bill.phone;
    const heights: number[] = [];
    bill.phone.toSend = async (picture, height, part) => {
      heights.push(height);
      if (height > 1600) throw new CannotOpen();
      return toSend(picture, height, part);
    };
    await bill.read();
    expect(heights).toEqual([2000, 1600]);
    expect(bill.results()).toEqual(["read"]);
  });

  test("S25.7 never more pages are asked for than a bill can have", async () => {
    const bill = open(photos(1), { lacks: "no_wasm" });
    bill.store.bill = { ...newBill("r"), token: "t1", pagesReserved: 60 };
    await bill.read();
    expect(bill.sent[0]).toMatchObject({
      route: "allowance",
      body: { totalPages: 60 },
    });
    expect(bill.results()).toEqual(["read"]);
  });

  test("S26.10 AI is off: a PDF, a good photo and a poor photo each reach a result", async () => {
    const bill = await read(["pdf of 1", "photo", "photo"], {
      sees: (_, picture) =>
        picture === "photo 3" ? withoutRow2() : pageWithRows(1, 3),
      replies: () => ({ code: "BUSY", retryAfterSeconds: 3600 }),
    });
    expect(bill.results()).toEqual(["read", "read", "partly"]);
    expect(bill.asks()).toEqual(["sessions"]);
  });
});

describe("S27 carrying on after a reload", () => {
  const mixed: Partial<Plan> = {
    text: (_, page) => ({
      real: true,
      ...pageWithRows(page * 3 - 2, page * 3),
    }),
    sees: (_, picture) =>
      picture === "photo 3" ? withoutRow2() : pageWithRows(7, 9),
  };
  const files = ["pdf of 2", "photo", "photo"];

  test("a page is read at most once more, wherever the tab was closed", async () => {
    const whole = await read(files, mixed);
    expect(whole.results()).toEqual(["read", "read", "read", "read"]);
    for (let at = 1; at < whole.saves(); at++) {
      const before = open(files, mixed);
      expect(await before.read(at), `save ${at}`).toBeNull();
      expect(before.running()).toEqual([]);
      const after = open(files, mixed, structuredClone(before.store));
      await after.read();
      expect(after.results(), `save ${at}`).toEqual(whole.results());
      const all = [...before.log, ...after.log].filter((line) =>
        /^(text|paddle|tesseract|send read)/.test(line),
      );
      for (const line of new Set(all))
        expect(
          all.filter((other) => other === line).length,
          `save ${at}: ${line}`,
        ).toBeLessThanOrEqual(2);
      // One page at most is done again.
      expect(all.length).toBeLessThanOrEqual(new Set(all).size + 1);
    }
  });

  /** Closes the tab as soon as this was done, and opens the bill again. */
  async function reload(
    names: string[],
    plan: Partial<Plan>,
    when: (bill: ReturnType<typeof open>) => boolean,
    kept?: Kept,
  ) {
    const bill = open(names, plan, kept);
    const job = bill.start();
    for (let i = 0; !when(bill); i++) {
      if (i > 2000) throw new Error("that never happens");
      await vi.advanceTimersByTimeAsync(250);
    }
    bill.work.stop();
    await job;
    return bill.store;
  }

  test("S27.1 the family is told from which page it goes on", async () => {
    const plan = { readerTakes: seconds(5) };
    const store = await reload(photos(3), plan, ({ log }) =>
      log.includes("paddle photo 2"),
    );
    const after = open(photos(3), plan, store);
    await after.read();
    expect(after.view().carriedOn).toBe(2);
    expect(after.log).not.toContain("paddle photo 1");
  });

  test("S27.2 between the readers, only the second one runs", async () => {
    const plan: Partial<Plan> = {
      readerTakes: (name) => seconds(name === "paddle" ? 5 : 10),
    };
    const store = await reload(photos(1), plan, ({ store }) =>
      Boolean(store.pages[0]?.paddle),
    );
    const after = open(photos(1), plan, store);
    await after.read();
    expect(after.log).not.toContain("paddle photo 1");
    expect(after.log).toContain("tesseract photo 1");
    expect(after.results()).toEqual(["read"]);
  });

  test("S27.4 a page that closed the tab once is tried again with 1 thread, in case the memory was short", async () => {
    const plan: Partial<Plan> = { threads: 4, readerTakes: seconds(5) };
    const store = await reload(photos(2), plan, ({ log }) =>
      log.includes("paddle photo 1"),
    );
    const after = open(photos(2), plan, store);
    await after.read();
    expect(after.log[0]).toBe("start paddle");
    expect(after.results()).toEqual(["read", "read"]);
  });

  test("S27.4 a page that closed the tab twice goes to AI, and so do the photos after it", async () => {
    const plan: Partial<Plan> = { sees: () => "hang" };
    const during = ({ log }: { log: string[] }) =>
      log.includes("paddle photo 1");
    const once = await reload(photos(2), plan, during);
    const twice = await reload(photos(2), plan, during, once);
    const after = open(photos(2), plan, twice);
    await after.read();
    expect(after.log.filter((line) => /^(start|paddle)/.test(line))).toEqual(
      [],
    );
    expect(after.view().bill.deviceUnfit).toBe("interrupted");
    const reads = after.sent.filter(({ route }) => route === "read");
    expect(reads.map(({ body }) => body.why)).toEqual([
      "reader_failed",
      "device_unfit",
    ]);
    expect(after.results()).toEqual(["read", "read"]);
  });

  test("S27.5 while AI reads a page, only that page is sent again, as an extra look", async () => {
    const plan = withAi((_, page) => (page === 1 ? good : "hang"));
    const store = await reload(photos(2), plan, ({ log }) =>
      log.includes("send read 2.1"),
    );
    const after = open(
      photos(2),
      withAi(() => good),
      store,
    );
    await after.read();
    expect(after.asks()).toEqual(["read 2.1"]);
    expect(after.sent[0]!.body).toMatchObject({
      firstForPage: false,
      look: "retake",
    });
    expect(after.view().bill.looksUsed).toBe(1);
    expect(after.results()).toEqual(["read", "read"]);
  });

  test("S27.6 the 4 minutes go on from the time that was used", async () => {
    const plan = { readerTakes: seconds(30) };
    const store = await reload(photos(12), plan, ({ log }) =>
      log.includes("paddle photo 5"),
    );
    expect(store.bill!.deviceMs).toBe(seconds(120));
    const after = open(photos(12), plan, store);
    await after.read();
    expect(after.log.filter((line) => line.startsWith("paddle"))).toHaveLength(
      4,
    );
    expect(after.asks()).toContain("read 9.1");
  });
});

describe("S28 in control while the phone reads", () => {
  test.each<[string, string, Partial<Plan>, string]>([
    ["the download", "photo", { download: "hang" }, "download"],
    ["the first reader", "photo", { sees: () => "hang" }, "paddle"],
    [
      "the second reader",
      "photo",
      { sees: (name) => (name === "paddle" ? pageWithRows(1, 3) : "hang") },
      "tesseract",
    ],
    ["pdf.js", "pdf of 1", { text: () => "hang" }, "pdf of 1 1"],
    ["a request for AI help", "photo", withAi(() => "hang"), "request"],
  ])(
    "S28.1 %s stops at once, and nothing that comes later counts",
    async (_, file, plan, running) => {
      const bill = open([file], plan);
      const job = bill.start();
      await vi.advanceTimersByTimeAsync(seconds(3));
      expect(bill.running()).toContain(running);
      const kept = JSON.stringify(bill.store);
      bill.work.stop();
      expect(bill.running()).toEqual([]);
      expect(await job).toBeNull();
      await vi.advanceTimersByTimeAsync(minutes(5));
      expect(bill.running()).toEqual([]);
      expect(JSON.stringify(bill.store)).toBe(kept);
      expect(bill.awake()).toBe(0);
    },
  );

  test("S28.2 reading that gets further is never idle", async () => {
    const bill = open(photos(60), {
      readerTakes: seconds(40),
      replies: () => ({ code: "BUSY", retryAfterSeconds: 3600 }),
    });
    const job = bill.start();
    let longest = 0;
    for (let i = 0; i < 40 * 60; i++) {
      await vi.advanceTimersByTimeAsync(1000);
      longest = Math.max(longest, bill.idleFor());
    }
    expect(longest).toBeLessThan(minutes(2));
    await finish(job);
  });
});

describe("S29 a page that cannot be read", () => {
  test("S29.1 AI says that it is hard to read, so the family can be asked", async () => {
    const bill = await read(
      photos(3),
      withAi((_, page) => (page === 2 ? "UNREADABLE" : good)),
    );
    expect(hardPages(bill.view())).toEqual([2]);
    await bill.reading.leaveOut(2);
    expect(hardPages(bill.view())).toEqual([]);
    expect(bill.results()).toEqual(["read", "skipped", "read"]);
  });

  test("S29.3 a clearer photo is read alone, on the phone first", async () => {
    const bill = await read(photos(2), {
      ...withAi((_, page) => (page === 2 ? "UNREADABLE" : good)),
      lacks: null,
      sees: (_, picture) =>
        picture === "photo 2" ? noColumns() : pageWithRows(1, 3),
    });
    expect(hardPages(bill.view())).toEqual([2]);
    bill.files.push({
      ...bill.files[1]!,
      place: 3,
      name: "better",
      instead: { file: 2, at: 1 },
    });
    const before = bill.log.length;
    Object.assign(bill.view(), await bill.reading.begin());
    await bill.read();
    expect(bill.log.slice(before)).toEqual([
      "start paddle",
      "start tesseract",
      "paddle better",
      "tesseract better",
      "stop paddle",
      "stop tesseract",
    ]);
    expect(bill.results()).toEqual(["read", "read"]);
    expect(bill.view().pages).toHaveLength(2);
  });

  test("S29.4 nothing on the bill could be read", async () => {
    const bill = await read(photos(1), {
      sees: noColumns,
      replies: () => ({ code: "BUSY", retryAfterSeconds: 3600 }),
    });
    expect(isAnyRead(bill.view())).toBe(false);
  });
});

describe("a problem that passes leaves nothing behind", () => {
  test("a part of the app that cannot be loaded does not mark the PDF page", async () => {
    const bill = open(["pdf of 1"]);
    const { openPdf } = bill.phone;
    bill.phone.openPdf = async () => {
      throw new Updated();
    };
    await expect(bill.read()).rejects.toThrow(Updated);
    expect(bill.page(1)).toMatchObject({
      results: {},
      canDraw: true,
      running: null,
    });
    bill.phone.openPdf = openPdf;
    await bill.read();
    expect(bill.results()).toEqual(["read"]);
  });

  test("a PDF that cannot be opened is still said to be so", async () => {
    const bill = open(["pdf of 1"]);
    bill.phone.openPdf = async () => {
      throw new CannotOpen();
    };
    await bill.read();
    expect(bill.results()).toEqual(["failed"]);
  });

  test("S21.5 the download is offered for a scanned PDF too", async () => {
    const bill = open(["pdf of 1"], {
      download: "works",
      saves: "data_saver",
      replies: () => ({ code: "BUSY", retryAfterSeconds: 3600 }),
      text: () => ({ real: false }),
    });
    expect(await bill.read()).toBe("download");
    bill.change({ download: "agreed", deviceUnfit: null });
    expect(await bill.read()).toBe("done");
    expect(bill.results()).toEqual(["read"]);
  });

  test.each(["at once", "after one try"] as const)(
    "S26.4 a signal that drops %s again and again uses up no look",
    async (how) => {
      const bill = open(photos(1), { sees: () => noColumns() });
      const answers = bill.plan.replies;
      let connected = false;
      bill.plan.replies = (request, time) => {
        if (request.route !== "read" || connected)
          return answers(request, time);
        if (how === "at once") bill.plan.online = false;
        return "lost";
      };
      for (let drop = 0; drop < 4; drop++) {
        expect(await bill.read()).toBe("signal");
        bill.plan.online = true;
      }
      expect(bill.page(1).asked).toBe(false);
      expect(bill.view().bill.looksUsed).toBe(0);
      connected = true;
      expect(await bill.read()).toBe("done");
      expect(bill.results()).toEqual(["read"]);
    },
  );

  test("NOT_A_BILL does not hide the rows that the phone read", async () => {
    const bill = await read(photos(1), {
      sees: () => withoutRow2(),
      replies: (request) =>
        request.route === "read" ? "NOT_A_BILL" : { token: "t", extraLooks: 2 },
    });
    expect(bill.results()).toEqual(["partly"]);
    expect(linesOf(bill.page(1))).toHaveLength(2);
  });

  test.each(["BAD_REQUEST", "PAGE_TOO_LARGE"] as const)(
    "a page that is refused with %s does not end the help for the others",
    async (code) => {
      const answers = madeUpPhone().plan.replies;
      const bill = await read(photos(2), {
        sees: () => noColumns(),
        replies: (request, time) =>
          request.about?.file === 1 ? code : answers(request, time),
      });
      expect(bill.view().bill.noHelp).toBeNull();
      expect(bill.results()).toEqual(["failed", "read"]);
    },
  );

  test("S25.4 a file that is lost in the storage fails alone, and the others are read", async () => {
    const bill = open(["pdf of 1", "photo"]);
    const { original } = bill.vault;
    let tries = 0;
    bill.vault.original = async (place) => {
      if (place !== 1) return original(place);
      tries++;
      throw new DOMException("lost", "NotReadableError");
    };
    expect(await bill.read()).toBe("done");
    expect(bill.results()).toEqual(["failed", "read"]);
    expect(tries).toBe(2);
  });

  test("a storage that fails once is asked again", async () => {
    const bill = open(["pdf of 1"]);
    const { original } = bill.vault;
    let tries = 0;
    bill.vault.original = async (place) => {
      if (tries++ === 0) throw new DOMException("closed", "InvalidStateError");
      return original(place);
    };
    await bill.read();
    expect(bill.results()).toEqual(["read"]);
  });

  test.each(["Read my bill", "a reload"])(
    "S21.4 a connection that was slow is tried again with %s",
    async (how) => {
      const bill = open(photos(2), { download: "slow_network" });
      await bill.read();
      expect(bill.view().bill.deviceUnfit).toBe("slow_network");
      const next =
        how === "a reload"
          ? await bill.reading.comeBack(bill.store.bill!, bill.store.pages)
          : await bill.reading.begin();
      expect(next.bill.deviceUnfit).toBeNull();
    },
  );

  test("S21.4 a reload does not begin a download that the family is asked about or declined", async () => {
    const bill = open(photos(1), {
      download: "slow_network",
      replies: () => ({ code: "BUSY", retryAfterSeconds: 3600 }),
    });
    expect(await bill.read()).toBe("download");
    const { store, reading } = bill;
    const again = await reading.comeBack(store.bill!, store.pages);
    expect(again.bill.deviceUnfit).toBe("slow_network");
    const declined = { ...store.bill!, download: "declined" as const };
    const after = await reading.comeBack(
      { ...declined, noHelp: null },
      store.pages,
    );
    expect(after.bill.deviceUnfit).toBe("slow_network");
  });
});

test("S25.4 a stored photo that cannot be read fails alone, and the next page is read", async () => {
  const bill = open(photos(2));
  const { original } = bill.vault;
  bill.vault.original = async (place) => {
    if (place === 1) throw new Error("lost");
    return original(place);
  };
  await bill.read();
  expect(bill.results()).toEqual(["failed", "read"]);
});
