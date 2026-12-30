import { items } from "@bill-check/core/items";
import { describe, expect, test, vi } from "vitest";
import { madeUpPhone, pageWithRows } from "../readers/made-up-phone";
import { createCheck } from "./check";
import { madeUpOpener, madeUpPdf, memoryStore, memoryTab } from "./memory";
import { ofAi, part, says, withDoubts } from "./made-up-reading";
import { Updated } from "./updated";
import { createVault } from "./vault";

// The whole check, from "Read my bill" to the first look. How each page is read is tested in reading.test.ts.

/** A check on the upload screen, with these files, on a made-up phone. */
async function readingCheck(
  files: Parameters<ReturnType<typeof createCheck>["addFiles"]>[0],
  plan: Parameters<typeof madeUpPhone>[0] = {},
  loadItems = async () => items,
) {
  const store = memoryStore();
  const tab = memoryTab();
  const made = madeUpPhone(plan);
  /** The clock of the check. It stands still unless a test moves it. */
  const clock = { time: 0 };
  const now = () => clock.time;
  const openTab = () => {
    const check = createCheck(createVault(store, tab, now), {
      tab,
      phone: made.phone,
      opener: madeUpOpener,
      loadItems,
      go: () => {},
      path: () => "/check",
      now,
      wait: () => new Promise(() => {}),
      trail: { read: () => null, write: () => {} },
      tellOthers: () => {},
    });
    return { check, state: () => check.getState() };
  };
  const { check, state } = openTab();
  void check.start();
  check.answer({ relationship: "adult", agreement: true });
  await check.agree();
  await check.choose("discharge");
  await check.addFiles(files);
  return { ...made, check, state, store, tab, clock, openTab };
}
/** A photo whose picture has an end, so that it does not count as cut off. */
const wholePhoto = (name: string) =>
  Object.assign(
    new Blob([
      new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0, 1, 0, 1]),
      " ".repeat(8),
      new Uint8Array([0xff, 0xda, 0, 2]),
      name,
      new Uint8Array([0xff, 0xd9]),
    ]),
    { name },
  );
const aiIsOff = () => ({ code: "BUSY" as const, retryAfterSeconds: 3600 });
const noText = () => ({ words: [], shape: 0.7 });
const openAgain = async ({
  openTab,
}: Awaited<ReturnType<typeof readingCheck>>) => {
  const next = openTab();
  await next.check.start();
  return next;
};

test("S24 a PDF and a photo are read, and the first look opens", async () => {
  const { check, state, sent } = await readingCheck([
    madeUpPdf("a.pdf", "2 pages"),
    wholePhoto("b.jpg"),
  ]);
  const seen: string[] = [];
  check.subscribe(() => seen.push(state().screen));
  await check.read();
  expect([...new Set(seen)]).toEqual(["upload", "reading", "first_look"]);
  expect(state().reading!.pages).toHaveLength(3);
  expect(state().reading!.now).toBeNull();
  expect(sent).toEqual([]);
});

test("S16.5 the password is asked once, and not again when the bill is read", async () => {
  const opened = await readingCheck([], {});
  const { check, state } = opened;
  const adding = check.addFiles([madeUpPdf("a.pdf", "1 pages password abc")]);
  await vi.waitFor(() => expect(state().asking).not.toBeNull());
  check.givePassword("abc");
  await adding;
  await check.read();
  expect(state().screen).toBe("first_look");
  // It is not saved, so a page that is still to be read needs it again after a reload.
  expect(JSON.stringify(opened.store.all())).not.toContain("abc");
});

test("S29.1 a page that is hard to read: the family goes on without it", async () => {
  const { check, state } = await readingCheck(
    [wholePhoto("a.jpg"), wholePhoto("b.jpg")],
    {
      sees: (_, picture) =>
        /b.jpg/.test(picture) ? noText() : pageWithRows(1, 3),
      replies: ({ route }) =>
        route === "read" ? "UNREADABLE" : { token: "t", extraLooks: 2 },
    },
  );
  await check.read();
  expect(state().screen).toBe("unreadable");
  await check.continueWithout(2);
  expect(state().screen).toBe("first_look");
});

test("S29.1 S29.3 or takes a clearer photo, which is read alone and takes its place", async () => {
  const { check, state, log, plan } = await readingCheck(
    [wholePhoto("a.jpg"), wholePhoto("b.jpg")],
    {
      sees: (_, picture) =>
        /b.jpg/.test(picture) ? noText() : pageWithRows(1, 3),
      replies: ({ route }) =>
        route === "read" ? "UNREADABLE" : { token: "t", extraLooks: 2 },
    },
  );
  await check.read();
  const before = log.length;
  await check.retake(2, [wholePhoto("better.jpg")]);
  expect(state().screen).toBe("first_look");
  expect(log.slice(before).join()).not.toContain("a.jpg");
  expect(state().reading!.pages).toHaveLength(2);
  expect(state().files.map(({ name }) => name)).toEqual([
    "a.jpg",
    "b.jpg",
    "better.jpg",
  ]);
  // One more photo of the same page: the one before it goes.
  plan.sees = () => pageWithRows(4, 6);
  await check.retake(2, [wholePhoto("best.jpg")]);
  expect(state().screen).toBe("first_look");
  expect(state().files.map(({ name }) => name)).toEqual([
    "a.jpg",
    "b.jpg",
    "best.jpg",
  ]);
  // Without the page itself, its photo is not needed either.
  await check.removeFile(state().files[1]!.place);
  expect(state().files.map(({ name }) => name)).toEqual(["a.jpg"]);
});

test("S29.3 a clearer photo that does not open changes nothing", async () => {
  const { check, state } = await readingCheck([wholePhoto("a.jpg")]);
  await check.read();
  await check.retake(1, [madeUpPdf("no-photo.pdf", "1 pages")]);
  expect(state().refused).toHaveLength(1);
  expect(state().files).toHaveLength(1);
  expect(state().screen).toBe("first_look");
});

test("S29.4 nothing could be read: the family can go back to its pages", async () => {
  const { check, state } = await readingCheck([wholePhoto("a.jpg")], {
    sees: noText,
    replies: aiIsOff,
  });
  await check.read();
  expect(state().screen).toBe("nothing_read");
  await check.backToPages();
  expect(state().screen).toBe("upload");
  await check.addFiles([wholePhoto("b.jpg")]);
  await check.read();
  expect(state().screen).toBe("nothing_read");
  expect(state().reading!.pages).toHaveLength(2);
});

test("S26.2 Try again: only what is missing is asked for", async () => {
  const { check, state, plan, sent } = await readingCheck(
    [wholePhoto("a.jpg"), wholePhoto("b.jpg")],
    {
      sees: (_, picture) =>
        /b.jpg/.test(picture) ? noText() : pageWithRows(1, 3),
      replies: aiIsOff,
    },
  );
  await check.read();
  expect(state()).toMatchObject({
    screen: "first_look",
    reading: { bill: { noHelp: { code: "BUSY" } } },
  });
  plan.replies = madeUpPhone().plan.replies;
  await check.tryAgain();
  expect(state()).toMatchObject({
    screen: "first_look",
    reading: { bill: { noHelp: null } },
  });
  expect(sent.filter(({ route }) => route === "read")).toHaveLength(1);
});

test("S26.4 the signal is back, and reading goes on by itself", async () => {
  const { check, state, plan } = await readingCheck([wholePhoto("a.jpg")], {
    sees: noText,
    online: false,
  });
  await check.read();
  expect(state()).toMatchObject({
    screen: "reading",
    reading: { now: { stage: "signal", pages: [1] } },
  });
  check.online();
  await vi.waitFor(() => expect(state().reading!.now?.stage).toBe("signal"));
  plan.online = true;
  check.online();
  await vi.waitFor(() => expect(state().screen).toBe("first_look"));
});

test("S28.4 a signal that comes back is not the family, so the 30 minutes go on", async () => {
  const { check, state, sent, tab, clock } = await readingCheck(
    [wholePhoto("a.jpg")],
    { sees: noText, online: false },
  );
  await check.read();
  const before = sent.length;
  clock.time = 10 * 60_000;
  check.online();
  await vi.waitFor(() => expect(sent.length).toBeGreaterThan(before));
  await vi.waitFor(() => expect(state().reading!.now?.stage).toBe("signal"));
  expect(tab.read()!.seen).toBe(0);
});

test('S26.4 "Continue without it" shows what the phone could read', async () => {
  const { check, state } = await readingCheck(
    [wholePhoto("a.jpg"), wholePhoto("b.jpg")],
    {
      sees: (_, picture) =>
        /b.jpg/.test(picture) ? noText() : pageWithRows(1, 3),
      online: false,
    },
  );
  await check.read();
  await check.skipSignal();
  expect(state().screen).toBe("first_look");
});

test.each([true, false])(
  "S21.5 the download question, answered with %s",
  async (agreed) => {
    const { check, state, log } = await readingCheck(
      [wholePhoto("a.jpg"), madeUpPdf("b.pdf", "1 pages")],
      { download: "works", saves: "data_saver", replies: aiIsOff },
    );
    await check.read();
    expect(state()).toMatchObject({
      screen: "reading",
      reading: { now: { stage: "download" } },
    });
    await check.chooseDownload(agreed);
    expect(state().screen).toBe("first_look");
    expect(log.includes("download")).toBe(agreed);
  },
);

test("S21.5 two taps at almost the same time: the first one counts", async () => {
  const { check, state } = await readingCheck([wholePhoto("a.jpg")], {
    download: "works",
    saves: "data_saver",
    replies: aiIsOff,
  });
  await check.read();
  await Promise.all([check.chooseDownload(true), check.chooseDownload(false)]);
  expect(state()).toMatchObject({
    screen: "first_look",
    reading: { bill: { download: "agreed" } },
  });
});

test("S29.4 a download that failed is tried again with the next Read my bill", async () => {
  const { check, state, plan } = await readingCheck([wholePhoto("a.jpg")], {
    download: "load_failed",
    replies: aiIsOff,
  });
  await check.read();
  expect(state().screen).toBe("nothing_read");
  plan.download = "works";
  await check.backToPages();
  await check.read();
  expect(state().screen).toBe("first_look");
});

test("S21.5 S29.4 who declined the download is asked again with the next Read my bill", async () => {
  const { check, state } = await readingCheck([wholePhoto("a.jpg")], {
    download: "works",
    saves: "data_saver",
    replies: aiIsOff,
  });
  await check.read();
  await check.chooseDownload(false);
  expect(state().screen).toBe("nothing_read");
  await check.backToPages();
  await check.read();
  expect(state().reading!.now).toEqual({ stage: "download" });
  await check.chooseDownload(true);
  expect(state().screen).toBe("first_look");
});

test("S23.4 S23.5 stop, see what there is, and read the rest later", async () => {
  const { check, state, plan, running } = await readingCheck(
    [wholePhoto("a.jpg"), wholePhoto("b.jpg")],
    {
      sees: (_, picture) =>
        /b.jpg/.test(picture) ? "hang" : pageWithRows(1, 3),
    },
  );
  void check.read();
  await vi.waitFor(() =>
    expect(state().reading?.now).toMatchObject({ stage: "device", page: 2 }),
  );
  await check.stopReading();
  expect(running()).toEqual([]);
  expect(state()).toMatchObject({
    screen: "first_look",
    reading: { pages: [{ leftOut: null }, { leftOut: "stopped" }] },
  });
  plan.sees = () => pageWithRows(1, 3);
  await check.readRest();
  expect(state()).toMatchObject({
    screen: "first_look",
    reading: { pages: [{ leftOut: null }, { leftOut: null }] },
  });
});

test("S27.1 a reload while reading: it goes on by itself, from the page where it was", async () => {
  const opened = await readingCheck(
    [wholePhoto("a.jpg"), wholePhoto("b.jpg")],
    {
      sees: (_, picture) =>
        /b.jpg/.test(picture) ? "hang" : pageWithRows(1, 3),
    },
  );
  void opened.check.read();
  await vi.waitFor(() =>
    expect(opened.state().reading?.pages[1]?.running).toBe("O1"),
  );
  opened.check.close();
  opened.plan.sees = () => pageWithRows(1, 3);
  const before = opened.log.length;
  const { state } = await openAgain(opened);
  expect(state().reading?.carriedOn).toBe(2);
  await vi.waitFor(() => expect(state().screen).toBe("first_look"));
  expect(opened.log.slice(before).join()).not.toContain("a.jpg");
});

test("S27.1 a reload on the first look brings it back, and reads nothing", async () => {
  const opened = await readingCheck([wholePhoto("a.jpg")]);
  await opened.check.read();
  const before = opened.log.length;
  const { state } = await openAgain(opened);
  expect(state().screen).toBe("first_look");
  expect(state().reading!.pages).toHaveLength(1);
  expect(opened.log).toHaveLength(before);
});

test("S27.7 a saved page that is damaged ends the check, and the family is told", async () => {
  const opened = await readingCheck([wholePhoto("a.jpg")]);
  await opened.check.read();
  for (const reading of opened.store.all().readings)
    new Uint8Array(reading.data)[3]! ^= 1;
  const { state } = await openAgain(opened);
  expect(state()).toMatchObject({ screen: "consent", notice: "notOpened" });
  expect(opened.store.all().checks).toEqual([]);
});

test("S28.1 discarding while the phone reads: all of it stops, and nothing is left", async () => {
  const { check, running, store } = await readingCheck([wholePhoto("a.jpg")], {
    sees: () => "hang",
  });
  void check.read();
  await vi.waitFor(() => expect(running()).toContain("paddle"));
  await check.discard();
  expect(running()).toEqual([]);
  expect(store.all()).toEqual({
    checks: [],
    files: [],
    pages: [],
    readings: [],
  });
});

test("a page that cannot be saved is said, and the family can try again", async () => {
  const { check, state, store } = await readingCheck([wholePhoto("a.jpg")]);
  const { saveReading } = store;
  store.saveReading = () => Promise.reject(new Error("full"));
  await check.read();
  expect(state()).toMatchObject({
    screen: "reading",
    problem: { field: "failed" },
    reading: { now: null },
  });
  store.saveReading = saveReading;
  await check.tryAgain();
  expect(state().screen).toBe("first_look");
});

test("S25.5 a result that cannot be saved does not send the page to AI", async () => {
  const { check, state, store, sent } = await readingCheck([
    wholePhoto("a.jpg"),
  ]);
  const { saveReading } = store;
  let saves = 0;
  store.saveReading = async (...what) => {
    // The second one is what the first reader saw.
    if (++saves === 2) throw new Error("busy");
    return saveReading(...what);
  };
  await check.read();
  expect(state().problem).toEqual({ field: "failed" });
  await check.tryAgain();
  expect(state().screen).toBe("first_look");
  expect(sent).toEqual([]);
});

test("S27.1 a reload on a screen before reading reads nothing by itself", async () => {
  const opened = await readingCheck([wholePhoto("a.jpg")], {
    sees: noText,
    replies: aiIsOff,
  });
  await opened.check.read();
  await opened.check.backToPages();
  await opened.check.addFiles([wholePhoto("b.jpg")]);
  await opened.check.back();
  expect(opened.state().screen).toBe("moment");
  const before = opened.log.length;
  const { state } = await openAgain(opened);
  await new Promise((done) => setTimeout(done, 50));
  expect(state().screen).toBe("moment");
  expect(opened.log).toHaveLength(before);
});

test("S27.1 a phone too full to note the interruption does not lose the bill", async () => {
  const opened = await readingCheck([wholePhoto("a.jpg")], {
    sees: () => "hang",
  });
  void opened.check.read();
  await vi.waitFor(() =>
    expect(opened.state().reading?.pages[0]?.running).toBe("O1"),
  );
  opened.check.close();
  const { saveReading } = opened.store;
  opened.store.saveReading = () => Promise.reject(new Error("full"));
  const { check, state } = await openAgain(opened);
  await vi.waitFor(() => expect(state().problem).toEqual({ field: "failed" }));
  expect(state()).toMatchObject({ screen: "reading", notice: null });
  expect(state().files).toHaveLength(1);
  opened.store.saveReading = saveReading;
  opened.plan.sees = () => pageWithRows(1, 3);
  await check.tryAgain();
  expect(state().screen).toBe("first_look");
});

test("S29.3 a clearer photo is read, also if the one before it cannot be erased", async () => {
  const { check, state, store, log } = await readingCheck([
    wholePhoto("a.jpg"),
  ]);
  await check.read();
  await check.retake(1, [wholePhoto("better.jpg")]);
  const { removeFile } = store;
  store.removeFile = () => Promise.reject(new Error("busy"));
  await check.retake(1, [wholePhoto("best.jpg")]);
  expect(log.join()).toContain("best.jpg");
  expect(state()).toMatchObject({ screen: "first_look", problem: null });
  store.removeFile = removeFile;
});

test("S17.2 a file that is erased leaves the list, also if its clearer photo cannot be erased", async () => {
  const { check, state, store } = await readingCheck([
    madeUpPdf("a.pdf", "2 pages"),
    wholePhoto("b.jpg"),
  ]);
  await check.read();
  await check.retake(2, [wholePhoto("better.jpg")]);
  const { removeFile } = store;
  let removed = 0;
  store.removeFile = async (place) => {
    if (++removed === 2) throw new Error("busy");
    return removeFile(place);
  };
  await check.removeFile(state().files[0]!.place);
  expect(state().problem).toEqual({ field: "failed" });
  expect(state().files.map(({ name }) => name)).toEqual([
    "b.jpg",
    "better.jpg",
  ]);
  await check.read();
  expect(state().screen).toBe("first_look");
});

test("S23.5 S29.4 who stopped before any page was read can read the bill again", async () => {
  const opened = await readingCheck(
    [wholePhoto("a.jpg"), wholePhoto("b.jpg")],
    {
      sees: () => "hang",
      replies: aiIsOff,
    },
  );
  const { check, state, plan } = opened;
  void check.read();
  await vi.waitFor(() =>
    expect(state().reading?.now).toMatchObject({ stage: "device" }),
  );
  await check.stopReading();
  expect(state().screen).toBe("nothing_read");
  await check.backToPages();
  plan.sees = () => pageWithRows(1, 3);
  await check.read();
  expect(state().screen).toBe("first_look");
  expect(state().reading!.pages.map(({ leftOut }) => leftOut)).toEqual([
    null,
    null,
  ]);
});

test("S21.4 a declined download does not start with Try again", async () => {
  const { check, state, log, plan } = await readingCheck(
    [madeUpPdf("a.pdf", "1 pages"), wholePhoto("b.jpg")],
    { download: "slow_network", replies: aiIsOff },
  );
  await check.read();
  expect(state().reading!.now).toEqual({ stage: "download" });
  await check.chooseDownload(false);
  expect(state().screen).toBe("first_look");
  plan.download = "works";
  await check.tryAgain();
  expect(log).not.toContain("download");
  // A new "Read my bill" asks again, and does not begin by itself.
  await check.retake(2, [wholePhoto("better.jpg")]);
  expect(log).not.toContain("download");
  expect(state().reading!.now).toEqual({ stage: "download" });
});

test("S27.4 a page that was interrupted twice is remembered after a third reload", async () => {
  const opened = await readingCheck(
    [wholePhoto("a.jpg"), wholePhoto("b.jpg")],
    { sees: () => "hang", online: false },
  );
  void opened.check.read();
  let { check, state } = opened;
  for (const stage of ["device", "device", "signal", "signal"]) {
    await vi.waitFor(() =>
      expect(state().reading?.now).toMatchObject({ stage }),
    );
    check.close();
    ({ check, state } = await openAgain(opened));
  }
  await vi.waitFor(() => expect(state().reading!.now?.stage).toBe("signal"));
  expect(state().reading!.bill.deviceUnfit).toBe("interrupted");
});

test("S17.8 a reader that is gone since an update asks for a reload", async () => {
  const { check, state, phone } = await readingCheck([wholePhoto("a.jpg")]);
  phone.startReader = () => ({
    reader: { read: () => new Promise(() => {}), stop: () => {} },
    ready: Promise.reject(new Updated()),
  });
  await check.read();
  expect(state()).toMatchObject({ updated: true, screen: "reading" });
  expect(state().reading!.pages[0]!.results).toEqual({});
});

test("S23.5 a second tap on Read my bill does nothing while the first is being saved", async () => {
  const { check, state, plan, log } = await readingCheck(
    [wholePhoto("a.jpg"), wholePhoto("b.jpg")],
    { sees: () => "hang", replies: aiIsOff },
  );
  void check.read();
  await vi.waitFor(() =>
    expect(state().reading?.now).toMatchObject({ stage: "device" }),
  );
  await check.stopReading();
  await check.backToPages();
  plan.sees = () => pageWithRows(1, 3);
  log.length = 0;
  const views: number[] = [];
  check.subscribe(() =>
    views.push(
      state().reading!.pages.filter(({ results }) => results.O1).length,
    ),
  );
  const [first] = state().files;
  await Promise.all([
    check.read(),
    check.read(),
    check.removeFile(first!.place),
  ]);
  expect(state().screen).toBe("first_look");
  expect(state().files).toHaveLength(2);
  // What was read never goes back to waiting, and nothing is read twice.
  expect(views).toEqual(views.toSorted());
  expect(log.filter((one) => one.startsWith("paddle"))).toHaveLength(2);
});

describe("S30.2 the family changes the hospital or the dates", () => {
  const stay = {
    hospital: "Neem Grove",
    admitted: "2026-12-10",
    discharged: "2026-12-14",
  };
  const onFirstLook = async () => {
    const one = await readingCheck([madeUpPdf("a.pdf", "2 pages")]);
    await one.check.read();
    expect(one.state()).toMatchObject({ screen: "first_look", items });
    return one;
  };

  test("the correction is kept after a reload, and nothing is sent", async () => {
    const one = await onFirstLook();
    one.check.beginCorrection();
    expect(one.state().correcting).toBe(true);
    await one.check.correct(stay, stay);
    expect(one.state()).toMatchObject({
      correcting: false,
      reading: { bill: { corrected: stay } },
    });
    const again = await openAgain(one);
    await vi.waitFor(() => expect(again.state().items).toBe(items));
    expect(again.state().reading!.bill.corrected).toEqual(stay);
    expect(one.sent).toEqual([]);
  });

  test("S30.3 one that cannot be right changes nothing", async () => {
    const { check, state } = await onFirstLook();
    check.beginCorrection();
    await check.correct({ ...stay, hospital: "" }, { hospital: "" });
    await check.correct({ ...stay, discharged: "2026-12-09" }, stay);
    expect(state()).toMatchObject({
      correcting: true,
      reading: { bill: { corrected: null } },
    });
    check.endCorrection();
    expect(state().correcting).toBe(false);
  });

  test("if it cannot be saved, the family stays and is told", async () => {
    const { check, state, store } = await onFirstLook();
    check.beginCorrection();
    const { update } = store;
    store.update = () => Promise.reject(new Error("full"));
    await check.correct(stay, stay);
    expect(state()).toMatchObject({
      correcting: true,
      problem: { field: "failed" },
      reading: { bill: { corrected: null } },
    });
    store.update = update;
    await check.correct(stay, stay);
    expect(state()).toMatchObject({ correcting: false, problem: null });
  });
});

test("S32.1 if the item list does not load, the result waits for it, and it can be tried again", async () => {
  let loads = 0;
  const { check, state } = await readingCheck(
    [madeUpPdf("a.pdf", "1 pages")],
    {},
    async () => {
      if (++loads <= 2) throw new Error("no signal");
      return items;
    },
  );
  await check.read();
  expect(state()).toMatchObject({
    screen: "reading",
    items: null,
    problem: { field: "failed" },
  });
  await check.tryAgain();
  expect(state()).toMatchObject({ screen: "first_look", items });
});

test("S23.5 S32.1 a result that is opened by stopping waits for the item list too", async () => {
  let loads = 0;
  const { check, state } = await readingCheck(
    [wholePhoto("a.jpg"), wholePhoto("b.jpg")],
    {
      sees: (_, picture) =>
        /b.jpg/.test(picture) ? "hang" : pageWithRows(1, 3),
    },
    async () => {
      if (++loads <= 2) throw new Error("no signal");
      return items;
    },
  );
  void check.read();
  await vi.waitFor(() =>
    expect(state().reading?.now).toMatchObject({ stage: "device", page: 2 }),
  );
  await check.stopReading();
  expect(state()).toMatchObject({
    screen: "reading",
    items: null,
    problem: { field: "failed" },
  });
  await check.tryAgain();
  expect(state()).toMatchObject({ screen: "first_look", items });
});

test("S17 'Read my bill' waits until a removed file is erased", async () => {
  const { check, state } = await readingCheck([
    wholePhoto("a.jpg"),
    wholePhoto("b.jpg"),
  ]);
  const removing = check.removeFile(state().files[0]!.place);
  await check.read();
  await removing;
  expect(state().screen).toBe("upload");
  await check.read();
  expect(state().reading!.pages).toHaveLength(1);
  expect(state().screen).toBe("first_look");
});

test("S42.5 S44.5 marks are kept and taken away, and more pages can be added", async () => {
  const opened = await readingCheck([madeUpPdf("a.pdf", "2 pages")]);
  const { check, state, store } = opened;
  await check.read();
  expect(await check.mark(["a", "b"], "ask")).toBe(true);
  expect(await check.mark(["b"], null)).toBe(true);
  expect(state().reading!.bill.marks).toEqual({ a: "ask" });

  // The message of a save that failed goes once a save works.
  const { update } = store;
  store.update = () => Promise.reject(new Error("full"));
  expect(await check.mark(["a"], "not_pursuing")).toBe(false);
  expect(state().problem).toEqual({ field: "failed" });
  store.update = update;
  expect(await check.mark(["a"], "not_pursuing")).toBe(true);
  expect(state().problem).toBeNull();

  // Any other message stays, with its "Try again".
  store.update = () => Promise.reject(new Error("full"));
  await check.addMorePages();
  store.update = update;
  expect(state().screen).toBe("first_look");
  expect(await check.mark(["b"], "ask")).toBe(true);
  expect(state().problem).toEqual({ field: "failed" });
  // Also after a save that failed and then worked.
  store.update = () => Promise.reject(new Error("full"));
  await check.mark(["b"], "ask");
  store.update = update;
  await check.mark(["b"], "ask");
  expect(state().problem).toEqual({ field: "failed" });

  await check.addMorePages();
  expect(state().screen).toBe("upload");
  const again = await openAgain(opened);
  expect(again.state().reading!.bill.marks).toEqual({
    a: "not_pursuing",
    b: "ask",
  });
});

test("S42.5 a mark does not move to the bill of another file", async () => {
  const { check, state } = await readingCheck([madeUpPdf("a.pdf", "2 pages")]);
  await check.read();
  await check.mark(["CAL-01@1.1"], "not_pursuing");
  await check.addMorePages();
  await check.removeFile(state().files[0]!.place);
  expect(state().reading!.bill.marks).toEqual({});
});

describe("S49 S50 doubtful rows, after the first look is shown", () => {
  const doubtful = { sees: withDoubts(5, 2) };
  const amounts = ({ reading }: { reading: unknown }) =>
    (reading as { pages: { crops?: { page: unknown }[] }[] }).pages.map(
      ({ crops }) => crops?.map(({ page }) => !!page),
    );

  test("the result opens first. The rows are looked at behind it, and it is saved", async () => {
    const { check, state, sent } = await readingCheck([wholePhoto("a.jpg")], {
      ...doubtful,
      replies: says([ofAi(part(1, 5))]),
    });
    const seen: string[] = [];
    check.subscribe(() =>
      seen.push(`${state().screen} ${state().reading?.now?.stage ?? "-"}`),
    );
    await check.read();
    const steps = seen.filter((one, i) => one !== seen[i - 1]);
    expect(steps.slice(-3)).toEqual([
      "first_look -",
      "first_look looks",
      "first_look -",
    ]);
    expect(sent.map(({ route }) => route)).toEqual([
      "sessions",
      "allowance",
      "read",
    ]);
    expect(amounts(state() as never)).toEqual([[true]]);
  });

  test("S50.1 the page is loaded again in the middle: the look is sent once more", async () => {
    let isGone = true;
    const answer = says([ofAi(part(1, 5))]);
    const opened = await readingCheck([wholePhoto("a.jpg")], {
      ...doubtful,
      replies: (request, time) =>
        request.route === "read" && isGone ? "hang" : answer(request, time),
    });
    void opened.check.read();
    await vi.waitFor(() =>
      expect(opened.sent.map(({ route }) => route)).toContain("read"),
    );
    isGone = false;
    const { state } = await openAgain(opened);
    await vi.waitFor(() => expect(amounts(state() as never)).toEqual([[true]]));
    expect(state().screen).toBe("first_look");
    expect(
      opened.sent
        .filter(({ route }) => route === "read")
        .map(({ body }) => body.firstForPage),
    ).toEqual([true, false]);
  });

  test("S50.2 AI is busy: the result stays, and Try again asks for what is left", async () => {
    const { check, state, plan } = await readingCheck([wholePhoto("a.jpg")], {
      ...doubtful,
      replies: says([aiIsOff()]),
    });
    await check.read();
    expect(state()).toMatchObject({ screen: "first_look", problem: null });
    expect(state().reading!.bill.noHelp).toMatchObject({ code: "BUSY" });
    plan.replies = says([ofAi(part(1, 5))]);
    await check.tryAgain();
    expect(state().screen).toBe("first_look");
    expect(state().reading!.bill.noHelp).toBeNull();
    expect(amounts(state() as never)).toEqual([[true]]);
  });

  test("S50.3 a look that failed is asked again only after Try again", async () => {
    const { check, state, plan, sent } = await readingCheck(
      [wholePhoto("a.jpg")],
      { ...doubtful, replies: says(["UNREADABLE"]) },
    );
    await check.read();
    expect(amounts(state() as never)).toEqual([[false]]);
    plan.replies = says([ofAi(part(1, 5))]);
    const before = sent.length;
    await check.tryAgain();
    expect(sent.length).toBe(before + 1);
    expect(amounts(state() as never)).toEqual([[true]]);
  });

  test("S53.5 S53.6 a family that went on stays on the bill check, over a reload and after a correction, until it is read again", async () => {
    const opened = await readingCheck([wholePhoto("a.jpg")], {
      ...doubtful,
      replies: says(["UNREADABLE"]),
    });
    await opened.check.read();
    await opened.check.leaveFirstLook();
    expect(opened.state().reading!.bill.firstLookLeft).toBe(true);
    const before = opened.sent.length;

    const { check, state } = await openAgain(opened);
    await vi.waitFor(() => expect(state().busy).toBe(false));
    expect(state().screen).toBe("first_look");
    expect(state().reading!.bill.firstLookLeft).toBe(true);
    check.beginCorrection();
    const stay = { admitted: "2026-03-01", discharged: "2026-03-04" };
    await check.correct({ hospital: "Hill Hospital", ...stay }, stay);
    expect(state().reading!.bill).toMatchObject({
      firstLookLeft: true,
      corrected: stay,
    });
    expect(opened.sent).toHaveLength(before);

    opened.plan.replies = says([ofAi(part(1, 5))]);
    await check.tryAgain();
    expect(state().reading!.bill.firstLookLeft).toBe(false);
    expect(opened.sent.length).toBeGreaterThan(before);
  });

  test("S50.8 the check is erased during a look: nothing is left, and nothing is sent any more", async () => {
    const opened = await readingCheck([wholePhoto("a.jpg")], {
      ...doubtful,
      replies: (request, time) =>
        request.route === "read"
          ? "hang"
          : says([ofAi(part(1, 5))])(request, time),
    });
    const { check, sent, running, store } = opened;
    void check.read();
    await vi.waitFor(() =>
      expect(sent.map(({ route }) => route)).toContain("read"),
    );
    await check.discard();
    expect(running()).toEqual([]);
    expect(sent.filter(({ route }) => route === "read")).toHaveLength(1);
    expect(JSON.stringify(store.all())).not.toContain("crops");
  });
});
