import { items } from "@bill-check/core/items";
import { afterEach, expect, test, vi } from "vitest";
import { noAnswers, type Answers, type Moment } from "./answers";
import { createCheck, type Browser } from "./check";
import {
  madeUpFile,
  madeUpOpener,
  madeUpPdf,
  madeUpPhoto,
  memoryStore,
  memoryTab,
} from "./memory";
import { madeUpPhone } from "../readers/made-up-phone";
import { Updated } from "./updated";
import { readSaved } from "./saved";
import { createVault, type Vault } from "./vault";

/** Makes erasing what other tabs saved fail, until the returned function is called. */
const breakErasing = (
  store: ReturnType<typeof memoryStore>,
  fail: () => Promise<void> = () => Promise.reject(new Error("busy")),
) => {
  const { eraseAll, eraseOld } = store;
  store.eraseAll = fail;
  store.eraseOld = fail;
  return () => void Object.assign(store, { eraseAll, eraseOld });
};

const vaultInMemory = () => createVault(memoryStore(), memoryTab(), () => 0);
const complete = { relationship: "adult", agreement: true } as const;

const go = vi.fn();
afterEach(() => void vi.useRealTimers());
const never = () => new Promise(() => {});
/** The browser of one tab, on the check's page unless a test says otherwise. */
const browser = (
  tab = memoryTab(),
  changes: Partial<Browser> = {},
): Browser => ({
  tab,
  opener: madeUpOpener,
  loadItems: async () => items,
  phone: madeUpPhone().phone,
  go,
  path: () => "/check",
  now: () => 0,
  wait: never,
  trail: { read: () => null, write: () => {} },
  tellOthers: () => {},
  ...changes,
});

const answered = (
  answers: Partial<Answers>,
  vault: Vault = vaultInMemory(),
  mine = browser(),
) => {
  const check = createCheck(vault, mine);
  void check.start();
  check.answer(answers);
  return check;
};

test.each([
  [{}, "relationship"],
  [{ agreement: true }, "relationship"],
  [{ relationship: "minor", agreement: true }, "guardian"],
  [{ relationship: "self" }, "agreement"],
] as [Partial<Answers>, string][])(
  "S2.4 S2.5 S2.7 %j stays on Consent and names the %s",
  (answers, field) => {
    const check = answered(answers);
    check.agree();
    expect(check.getState()).toMatchObject({
      screen: "consent",
      problem: { field },
    });
  },
);

test("S2.8 a complete answer opens Moment", async () => {
  const check = answered(complete);
  await check.agree();
  expect(check.getState()).toMatchObject({ screen: "moment", problem: null });
});

test("a message goes away once its problem is solved, and not before", () => {
  const check = answered({});
  void check.agree();
  check.answer({ agreement: true });
  expect(check.getState().problem).toEqual({ field: "relationship" });
  check.answer({ relationship: "self" });
  expect(check.getState().problem).toBeNull();
});

test("the screen hears about each change until it stops listening", () => {
  const check = answered({});
  const listener = vi.fn();
  const stop = check.subscribe(listener);
  check.answer({ relationship: "self" });
  expect(listener).toHaveBeenCalledTimes(1);
  stop();
  check.agree();
  expect(listener).toHaveBeenCalledTimes(1);
});

test("S3.1 S3.4 saying no forgets every answer, and the notice opens fresh", async () => {
  const check = answered({ relationship: "minor", guardian: true });
  check.answer({ guardian: true, agreement: true });
  await check.decline();
  expect(check.getState()).toMatchObject({
    screen: "declined",
    answers: noAnswers,
    problem: null,
  });
  check.begin();
  expect(check.getState()).toMatchObject({
    screen: "consent",
    answers: noAnswers,
    problem: null,
  });
});

test('"Check a bill" keeps an unfinished check as it is', async () => {
  const check = answered(complete);
  await check.agree();
  check.begin();
  expect(check.getState().screen).toBe("moment");
});

test("S6.1 nothing is saved before the family agrees", async () => {
  const vault = vaultInMemory();
  const begin = vi.spyOn(vault, "begin");
  const check = answered({ relationship: "self" }, vault);
  await check.agree();
  expect(begin).not.toHaveBeenCalled();
  expect(await vault.open()).toBeNull();
});

test("S6.4 the answers are saved once the family agrees, and Moment waits for it", async () => {
  const vault = vaultInMemory();
  const check = answered(complete, vault);
  const agreed = check.agree();
  expect(check.getState().screen).toBe("consent");
  await agreed;
  expect(await vault.open()).toEqual({
    version: 3,
    bill: null,
    screen: "moment",
    answers: {
      relationship: "adult",
      guardian: false,
      agreement: true,
      moment: null,
    },
  });
});

test("S6.7 a browser that cannot lock stays on Consent and says so", async () => {
  const vault = vaultInMemory();
  vault.begin = () => Promise.reject(new Error("no storage"));
  const check = answered(complete, vault);
  await check.agree();
  expect(check.getState()).toMatchObject({
    screen: "consent",
    answers: complete,
    problem: { field: "lock" },
  });
});

test("while the answers are being saved, a second press or a change does nothing", async () => {
  const vault = vaultInMemory();
  const begin = vi.spyOn(vault, "begin");
  const check = answered(complete, vault);
  const agreed = check.agree();
  void check.agree();
  check.answer({ relationship: "minor" });
  await agreed;
  expect(begin).toHaveBeenCalledTimes(1);
  expect(check.getState().answers.relationship).toBe("adult");
});

test("S3.2 saying no while the answers are being saved still leaves nothing", async () => {
  const vault = vaultInMemory();
  const check = answered(complete, vault);
  const agreed = check.agree();
  const declined = check.decline();
  await Promise.all([agreed, declined]);
  expect(check.getState().screen).toBe("declined");
  expect(await vault.open()).toBeNull();

  // The next agreement starts a new check.
  check.begin();
  check.answer(complete);
  await check.agree();
  expect(check.getState()).toMatchObject({ screen: "moment", notice: null });
});

test("S3.2 S8.6 when erasing fails, the family is told, and a second try works", async () => {
  const store = memoryStore();
  const { erase } = store;
  const vault = createVault(store, memoryTab(), () => 0);
  const check = answered(complete, vault);
  const agreed = check.agree();
  store.erase = () => Promise.reject(new Error("busy"));
  await vi.waitFor(() => expect(store.all().checks).toHaveLength(1));
  await Promise.all([agreed, check.decline()]);
  expect(check.getState()).toMatchObject({
    screen: "consent",
    answers: noAnswers,
    problem: { field: "erase" },
  });
  expect(store.all().checks).toHaveLength(1);

  store.erase = erase;
  await check.decline();
  expect(check.getState().screen).toBe("declined");
  expect(store.all().checks).toEqual([]);
});

test.each<Moment>(["stay", "discharge", "paid"])(
  "S4.4 %s is remembered, and Add the bill opens",
  async (moment) => {
    const vault = vaultInMemory();
    const check = answered(complete, vault);
    await check.agree();
    await check.choose(moment);
    const answers = { ...noAnswers, ...complete, moment };
    expect(check.getState()).toMatchObject({
      screen: "upload",
      answers,
      problem: null,
    });
    expect(readSaved(await vault.open())).toEqual({
      version: 3,
      bill: null,
      screen: "upload",
      answers,
    });
  },
);

test("an answer that cannot be saved keeps the family on Moment and says so", async () => {
  const vault = vaultInMemory();
  const check = answered(complete, vault);
  await check.agree();
  const { save } = vault;
  vault.save = () => Promise.reject(new Error("full"));
  await check.choose("paid");
  expect(check.getState()).toMatchObject({
    screen: "moment",
    answers: { moment: null },
    problem: { field: "failed" },
  });
  vault.save = save;
  await check.choose("paid");
  expect(check.getState()).toMatchObject({ screen: "upload", problem: null });
});

test("S8.5 a tap that finds the saved check gone opens Start, which says it was erased", async () => {
  const { check, store, tab, next } = await openTab();
  await vanish(store);
  await check.choose("stay");
  expect(go).toHaveBeenCalledExactlyOnceWith("/");
  expect(check.getState().answers).not.toEqual(noAnswers);
  expect(tab.read()).toBeNull();
  expect((await next("/")).getState()).toMatchObject({
    answers: noAnswers,
    notice: "erased",
  });
});

test("S8.5 a check that vanishes while it is being opened was erased too", async () => {
  go.mockClear();
  const { check, tab } = await reload(1, ({ store }) => {
    store.update = async () => false;
  });
  expect(go).toHaveBeenCalledExactlyOnceWith("/");
  expect(check.getState().notice).toBeNull();
  expect(tab.leaving()).toMatchObject({ why: "discarded", done: true });
});

test("S5.7 S7.6 Back opens the screen before, with the answers kept and saved", async () => {
  const vault = vaultInMemory();
  const check = answered(complete, vault);
  await check.agree();
  await check.choose("stay");
  const answers = { ...noAnswers, ...complete, moment: "stay" };
  for (const screen of ["moment", "consent"]) {
    await check.back();
    expect(check.getState()).toMatchObject({ screen, answers });
    expect(readSaved(await vault.open())).toMatchObject({ screen, answers });
  }
  await check.back();
  expect(check.getState().screen).toBe("consent");
});

test("agreeing again after Back changes the saved check, and keeps its pages", async () => {
  const vault = vaultInMemory();
  const check = answered(complete, vault);
  await check.agree();
  await vault.addFile(madeUpFile("a.pdf"), new Uint8Array([1]));
  await check.back();
  check.answer({ relationship: "passed" });
  await check.agree();
  expect(readSaved(await vault.open())).toMatchObject({
    screen: "moment",
    answers: { relationship: "passed" },
  });
  expect(await vault.files()).toMatchObject([{ name: "a.pdf" }]);
});

test("S5.8 saying no after agreeing erases everything saved, and agreeing starts new", async () => {
  const store = memoryStore();
  const vault = createVault(store, memoryTab(), () => 0);
  const check = answered(complete, vault);
  await check.agree();
  await vault.addFile(madeUpFile(), new Uint8Array());
  await check.back();
  await check.decline();
  expect(check.getState()).toMatchObject({
    screen: "declined",
    answers: noAnswers,
  });
  expect(store.all()).toEqual({
    checks: [],
    files: [],
    pages: [],
    readings: [],
  });

  check.begin();
  check.answer(complete);
  await check.agree();
  expect(check.getState().screen).toBe("moment");
});

/** Agrees, chooses a moment, then opens a new page in the same tab at the given time. */
const reload = async (
  minutes: number,
  prepare?: (parts: {
    first: ReturnType<typeof createCheck>;
    store: ReturnType<typeof memoryStore>;
    tab: ReturnType<typeof memoryTab>;
  }) => unknown,
) => {
  const store = memoryStore();
  const tab = memoryTab();
  let time = 1_000_000;
  const vault = createVault(store, tab, () => time);
  const mine = browser(tab, { now: () => time });
  const first = answered(complete, vault, mine);
  await first.agree();
  await first.choose("paid");
  await prepare?.({ first, store, tab });
  time += minutes * 60_000;
  const second = createCheck(vault, mine);
  expect(second.getState().screen).toBe("opening");
  await second.start();
  return { check: second, store, tab, vault };
};

test("S7.1 S7.6 each screen comes back after a reload, with its answers", async () => {
  const answers = { ...noAnswers, ...complete, moment: "paid" };
  for (const [backs, screen] of ["upload", "moment", "consent"].entries()) {
    const { check } = await reload(29, async ({ first }) => {
      for (let i = 0; i < backs; i++) await first.back();
    });
    expect(check.getState()).toMatchObject({
      screen,
      answers,
      problem: null,
      notice: null,
    });
  }
});

test("S7.1 at 29:59 the check comes back and counts as used; at 30:00 it is erased", async () => {
  const kept = await reload(30 - 1 / 60);
  expect(kept.check.getState().screen).toBe("upload");
  expect(kept.vault.lastUsed()).toBe(1_000_000 + 1_799_000);

  const erased = await reload(30);
  expect(erased.check.getState().answers).toEqual(noAnswers);
  expect(erased.tab.leaving()).toEqual({ why: "idle", done: true });
  expect(go).toHaveBeenLastCalledWith("/check");
  expect(erased.store.all().checks).toEqual([]);
  expect(erased.tab.read()).toBeNull();
});

test("S7.3 a check that came back can go on", async () => {
  const { check, store } = await reload(5);
  await check.back();
  check.begin();
  expect(check.getState().screen).toBe("moment");
  await check.choose("stay");
  expect(check.getState()).toMatchObject({ screen: "upload", problem: null });
  expect(store.all().checks).toHaveLength(1);
});

test("a saved check that is damaged is erased, and the family is told", async () => {
  const { check, store, tab } = await reload(1, ({ store }) =>
    store.update(store.all().checks[0]!.id, { data: new ArrayBuffer(40) }),
  );
  expect(check.getState()).toMatchObject({
    screen: "consent",
    answers: noAnswers,
    problem: null,
    notice: "notOpened",
  });
  expect(store.all().checks).toEqual([]);
  expect(tab.read()).toBeNull();
});

/** Erases the saved check without the tab hearing of it, as a discard in another tab can. */
const vanish = (store: ReturnType<typeof memoryStore>) =>
  store.erase(store.all().checks[0]!.id);

test("S8.5 a check that was erased elsewhere opens Start, which says it was erased", async () => {
  go.mockClear();
  const { check, tab, vault } = await reload(1, ({ store }) => vanish(store));
  expect(go).toHaveBeenCalledExactlyOnceWith("/");
  expect(check.getState()).toMatchObject({
    screen: "opening",
    answers: noAnswers,
  });
  expect(tab.read()).toBeNull();

  const start = createCheck(vault, browser(tab, { path: () => "/" }));
  await start.start();
  expect(start.getState()).toMatchObject({
    screen: "consent",
    answers: noAnswers,
    notice: "erased",
  });
  expect(tab.leaving()).toBeNull();
});

test("S8.5 a tab on Start says it without loading the page again", async () => {
  const { store, next } = await openTab();
  await vanish(store);
  expect((await next("/")).getState().notice).toBe("erased");
  expect(go).not.toHaveBeenCalled();
});

test("S8.6 a missing check is not called erased if the rest cannot be erased", async () => {
  const { store, next } = await openTab();
  await vanish(store);
  store.erase = () => Promise.reject(new Error("busy"));
  expect((await next("/")).getState().notice).toBe("notErased");
});

test("a page starts only once", async () => {
  const check = createCheck(vaultInMemory(), browser());
  await check.start();
  check.answer({ relationship: "self" });
  await check.start();
  expect(check.getState().answers.relationship).toBe("self");
});

/** A tab with a check on Add the bill. */
const openTab = async (
  store = memoryStore(),
  changes: Partial<Browser> = {},
) => {
  const tab = memoryTab();
  const vault = createVault(store, tab, () => 0);
  const check = createCheck(vault, browser(tab, changes));
  await check.start();
  check.answer(complete);
  await check.agree();
  await check.choose("paid");
  go.mockClear();
  /** The page that opens next in the same tab. */
  const next = async (path: string) => {
    const page = createCheck(
      vault,
      browser(tab, { ...changes, path: () => path }),
    );
    await page.start();
    return page;
  };
  return { check, vault, tab, store, next };
};

test("S8.3 S8.4 discarding erases all, then Start says so once", async () => {
  const { check, tab, store, vault, next } = await openTab();
  await vault.addFile(madeUpFile(), new Uint8Array([1]));
  const discarded = check.discard();
  // The answers leave the screen and the key goes before anything else happens.
  expect(check.getState()).toMatchObject({
    screen: "opening",
    answers: noAnswers,
  });
  expect(tab.read()).toBeNull();
  await discarded;
  expect(store.all()).toEqual({
    checks: [],
    files: [],
    pages: [],
    readings: [],
  });
  expect(go).toHaveBeenCalledExactlyOnceWith("/");
  expect((await next("/")).getState()).toMatchObject({
    screen: "consent",
    answers: noAnswers,
    notice: "erased",
  });
  expect((await next("/")).getState().notice).toBeNull();
  expect((await next("/check")).getState()).toMatchObject({
    screen: "consent",
    answers: noAnswers,
    notice: null,
  });
});

test("the message on Start is not repeated on Consent", async () => {
  const { check, next } = await openTab();
  await check.discard();
  const start = await next("/");
  start.begin();
  expect(start.getState()).toMatchObject({ screen: "consent", notice: null });
});

test("S8.5 discarding erases the check of another tab, which returns to Start", async () => {
  const store = memoryStore();
  const other = await openTab(store);
  const tellOthers = vi.fn();
  const { check } = await openTab(store, { tellOthers });
  await check.discard();
  expect(tellOthers).toHaveBeenCalledExactlyOnceWith("discarded");
  go.mockClear();
  await other.check.heard("discarded", 0);
  expect(other.tab.read()).toBeNull();
  expect(go).toHaveBeenCalledExactlyOnceWith("/");
  expect((await other.next("/")).getState().notice).toBe("erased");
});

test("S8.5 a tab with unsaved answers hears of a discard too, but one with nothing to lose stays", async () => {
  const check = answered({ relationship: "minor" });
  go.mockClear();
  await check.heard("idle", 0);
  expect(go).not.toHaveBeenCalled();
  await check.decline();
  await check.heard("discarded", 0);
  expect(go).not.toHaveBeenCalled();
  check.begin();
  await check.heard("discarded", 0);
  expect(go).not.toHaveBeenCalled();
  check.answer({ relationship: "self" });
  await check.heard("discarded", 0);
  expect(go).toHaveBeenCalledExactlyOnceWith("/");
});

let stuck = false;
afterEach(() => void (stuck = false));
test.each<[string, Partial<Browser>, () => Promise<void>]>([
  ["fails", {}, () => Promise.reject(new Error("busy"))],
  [
    "never finishes",
    { wait: (time) => (stuck && time === 5000 ? Promise.resolve() : never()) },
    () => new Promise(() => {}),
  ],
])(
  "S8.6 when erasing %s, Start says so, and tries again until it works",
  async (_, changes, eraseAll) => {
    const { check, store, tab, next } = await openTab(memoryStore(), changes);
    stuck = true;
    const repair = breakErasing(store, eraseAll);
    await check.discard();
    expect(go).toHaveBeenCalledExactlyOnceWith("/");
    expect(tab.leaving()).toMatchObject({ why: "discarded", done: false });
    for (let i = 0; i < 2; i++)
      expect((await next("/")).getState()).toMatchObject({
        answers: noAnswers,
        notice: "notErased",
      });
    expect(store.all().checks).toHaveLength(1);

    repair();
    // The time limit is only for a browser that is stuck.
    const last = createCheck(
      createVault(store, tab, () => 0),
      browser(tab, { path: () => "/" }),
    );
    await last.start();
    expect(last.getState().notice).toBe("erased");
    expect(store.all().checks).toEqual([]);
  },
);

test("S8.7 discarding stops work at once, and a late answer changes nothing", async () => {
  const { check, vault, store } = await openTab();
  const events: string[] = [];
  let answer = () => {};
  const work = check.work
    .run((signal) => {
      signal.addEventListener("abort", () => events.push("stopped"));
      return new Promise<void>((done) => (answer = done));
    })
    .then(() => vault.addFile(madeUpFile(), new Uint8Array()))
    .catch((error) => events.push(error.constructor.name));
  go.mockImplementationOnce(() => events.push("next page"));
  const discarded = check.discard();
  expect(events).toEqual(["stopped"]);
  answer();
  await Promise.all([discarded, work]);
  expect(events).toEqual(["stopped", "Stopped", "next page"]);
  expect(store.all()).toEqual({
    checks: [],
    files: [],
    pages: [],
    readings: [],
  });
});

test("S9.3 the ended screen is shown once, and a reload after it opens Start", async () => {
  const { tab, next } = await openTab();
  tab.clear();
  tab.leave({ why: "idle", done: true });
  expect((await next("/check")).getState().screen).toBe("ended");
  await next("/check");
  expect(go).toHaveBeenLastCalledWith("/");
  expect((await next("/")).getState()).toMatchObject({
    screen: "consent",
    notice: null,
  });
});

test("S10.2 a session that ended on Start is told on the ended screen", async () => {
  const { tab, next } = await openTab();
  tab.clear();
  tab.leave({ why: "idle", done: false, until: 0 });
  await next("/");
  expect(go).toHaveBeenLastCalledWith("/check");
  const ended = await next("/check");
  expect(ended.getState().screen).toBe("ended");
  ended.begin(); // after the browser's Back button
  expect(ended.getState().screen).toBe("consent");
});

test("a phone too full to note the time does not lose a check that opens", async () => {
  const { check, store } = await reload(5, ({ store }) => {
    store.update = () => Promise.reject(new Error("full"));
  });
  expect(check.getState()).toMatchObject({ screen: "upload", notice: null });
  expect(store.all().checks).toHaveLength(1);
});

test("S8.6 a check that cannot be opened or erased is not called erased", async () => {
  const { check } = await reload(5, ({ store }) => {
    store.get = () => Promise.reject(new Error("broken"));
    store.erase = () => Promise.reject(new Error("broken"));
  });
  expect(check.getState()).toMatchObject({
    screen: "consent",
    notice: "notErased",
  });
});

test("a new check after an ended one stays after a reload", async () => {
  const { tab, next } = await openTab();
  tab.clear();
  tab.leave({ why: "idle", done: true });
  const page = await next("/check");
  page.begin();
  page.answer(complete);
  await page.agree();
  expect((await next("/check")).getState().screen).toBe("moment");
});

test("S8.6 no new check begins until the one before is erased", async () => {
  const { check, store, tab, next } = await openTab();
  const repair = breakErasing(store);
  await check.discard();
  const page = await next("/");
  page.begin();
  page.answer(complete);
  await page.agree();
  expect(page.getState()).toMatchObject({
    screen: "consent",
    problem: { field: "erase" },
  });
  expect(tab.read()).toBeNull();
  repair();
  await page.agree();
  expect(page.getState().screen).toBe("moment");
  expect(store.all().checks).toHaveLength(1);
  expect(tab.leaving()).toBeNull();
});

test("S8.5 S12.4 trying again to erase leaves a check begun since then alone, and does not say that everything went", async () => {
  const store = memoryStore();
  let time = 1000;
  const open = async (tellOthers = vi.fn()) => {
    const tab = memoryTab();
    const vault = createVault(store, tab, () => time);
    const mine = browser(tab, { now: () => time, tellOthers });
    const start = async () => {
      const check = createCheck(vault, mine);
      await check.start();
      return check;
    };
    const check = await start();
    check.answer(complete);
    await check.agree();
    return { check, tab, tellOthers, start };
  };
  const discarding = await open();
  await open(); // a second tab, whose check the discard has to erase too
  const repair = breakErasing(store);
  await discarding.check.discard();
  time += 60_000;
  const newer = await open();
  repair();

  const page = await discarding.start();
  expect(page.getState().notice).toBe("checkErased");
  expect(store.all().checks.map(({ id }) => id)).toEqual([
    newer.tab.read()!.id,
  ]);
  // The other tabs were told at the first try. Telling them again would end the newer check.
  expect(discarding.tellOthers).toHaveBeenCalledTimes(1);
});

test("S8.5 S8.6 trying again erases a check from before the discard, although it was used since", async () => {
  const store = memoryStore();
  let time = 1000;
  const open = async () => {
    const tab = memoryTab();
    const vault = createVault(store, tab, () => time);
    const mine = browser(tab, { now: () => time });
    const start = async () => {
      const check = createCheck(vault, mine);
      await check.start();
      return check;
    };
    const check = await start();
    check.answer(complete);
    await check.agree();
    return { check, start };
  };
  const unhearing = await open(); // the message of the discard never reaches it
  const discarding = await open();
  const repair = breakErasing(store);
  await discarding.check.discard();
  time += 60_000;
  await unhearing.check.choose("paid");
  repair();

  expect((await discarding.start()).getState().notice).toBe("erased");
  expect(store.all().checks).toEqual([]);
});

test("S8.6 S9.7 trying again erases this tab's check although the clock had gone back", async () => {
  const store = memoryStore();
  const tab = memoryTab();
  let time = 1_000_000;
  const vault = createVault(store, tab, () => time);
  const mine = browser(tab, { now: () => time });
  const check = createCheck(vault, mine);
  await check.start();
  check.answer(complete);
  await check.agree();
  const repair = breakErasing(store);
  go.mockClear();
  time -= 60_000; // so the saved check now seems to be from the future
  check.noticed(true);
  await vi.waitFor(() => expect(go).toHaveBeenCalled());
  expect(store.all().checks).toHaveLength(1);
  repair();

  await createCheck(
    createVault(store, tab, () => time),
    mine,
  ).start();
  expect(store.all().checks).toEqual([]);
});

const minute = 60_000;

/** A tab with a check, just used, whose clock and timers the test moves. */
const clocked = async (store = memoryStore()) => {
  vi.useFakeTimers({ now: Date.UTC(2026, 11, 28, 10) });
  const tab = memoryTab();
  const now = () => Date.now();
  const vault = createVault(store, tab, now);
  const tellOthers = vi.fn();
  const opener = { ...madeUpOpener, prepare: vi.fn() };
  const mine = browser(tab, {
    now,
    opener,
    wait: (milliseconds) =>
      new Promise((done) => setTimeout(done, milliseconds)),
    tellOthers,
  });
  const check = createCheck(vault, mine);
  await check.start();
  check.answer(complete);
  await check.agree();
  go.mockClear();
  return {
    check,
    vault,
    tab,
    store,
    opener,
    tellOthers,
    next: async () => {
      const page = createCheck(vault, mine);
      await page.start();
      return page;
    },
    /** Moves the clock while the phone is awake. */
    pass: (minutes: number, seconds = 0) =>
      vi.advanceTimersByTimeAsync(minutes * minute + seconds * 1000),
    /** Moves only the clock, as when the phone sleeps or someone changes the time. */
    sleep: (minutes: number, seconds = 0) =>
      vi.setSystemTime(Date.now() + minutes * minute + seconds * 1000),
  };
};

test("S9.1 the warning opens at 25:00, not at 24:59", async () => {
  const { check, pass } = await clocked();
  await pass(24, 59);
  expect(check.getState().warning).toBe(false);
  await pass(0, 1);
  expect(check.getState()).toMatchObject({ warning: true, screen: "moment" });
});

test("S9.3 nothing is erased at 29:59, and everything at 30:00", async () => {
  const { check, vault, store, tab, tellOthers, pass, next } = await clocked();
  await vault.addFile(madeUpFile(), new Uint8Array([1]));
  await pass(29, 59);
  expect(store.all().pages).toHaveLength(1);
  expect(tab.read()).not.toBeNull();
  await pass(0, 1);
  expect(store.all()).toEqual({
    checks: [],
    files: [],
    pages: [],
    readings: [],
  });
  expect(tab.read()).toBeNull();
  expect(check.getState()).toMatchObject({
    screen: "opening",
    answers: noAnswers,
    warning: false,
  });
  expect(tellOthers).toHaveBeenCalledExactlyOnceWith("idle");
  expect(go).toHaveBeenCalledExactlyOnceWith("/check");
  expect((await next()).getState()).toMatchObject({
    screen: "ended",
    ended: "idle",
  });
});

test("S9.2 Keep going closes the warning and starts the 30 minutes again", async () => {
  const { check, pass } = await clocked();
  await pass(29, 59);
  check.keepGoing();
  expect(check.getState()).toMatchObject({ warning: false, screen: "moment" });
  await pass(24, 59);
  expect(check.getState().warning).toBe(false);
  await pass(0, 1);
  expect(check.getState().warning).toBe(true);
  await pass(4, 59);
  expect(go).not.toHaveBeenCalled();
  await pass(0, 1);
  expect(go).toHaveBeenCalledExactlyOnceWith("/check");
});

test("S9.4 use before the warning starts the 30 minutes again, but not after it", async () => {
  const { check, pass } = await clocked();
  await pass(24, 59);
  check.noticed(true);
  await pass(24, 59);
  expect(check.getState().warning).toBe(false);
  await pass(0, 1);
  check.noticed(true); // such as a touch in a pocket
  expect(check.getState().warning).toBe(true);
  await pass(5);
  expect(go).toHaveBeenCalledOnce();
});

test("S9.4 coming back to the tab is not use", async () => {
  const { check, pass } = await clocked();
  await pass(20);
  check.noticed(false);
  await pass(5);
  expect(check.getState().warning).toBe(true);
});

test("S9.4 saving an answer is use, and scrolling saves the time at most once a second", async () => {
  const { check, store, pass } = await clocked();
  await pass(20);
  await check.choose("paid");
  await pass(24, 59);
  expect(check.getState().warning).toBe(false);
  const update = vi.spyOn(store, "update");
  for (let i = 0; i < 100; i++) {
    check.noticed(true);
    await vi.advanceTimersByTimeAsync(20);
  }
  expect(update.mock.calls.length).toBeLessThanOrEqual(3);
  expect(store.all().checks[0]!.seen).toBeGreaterThan(Date.now() - 1100);
});

test("S9.5 no warning while work makes progress, and counting starts when it ends", async () => {
  const { check, pass } = await clocked();
  let further = () => {};
  let end = () => {};
  const work = check.work.run((_, progress) => {
    further = progress;
    return new Promise<void>((done) => (end = done));
  });
  for (let i = 0; i < 4; i++) {
    await pass(20);
    further();
  }
  await pass(10);
  expect(check.getState().warning).toBe(false);
  end();
  await work;
  await pass(24, 59);
  expect(check.getState().warning).toBe(false);
  await pass(0, 1);
  expect(check.getState().warning).toBe(true);
});

test("S9.5 waiting for a signal counts as idle, and new progress closes the warning", async () => {
  const { check, pass } = await clocked();
  let further = () => {};
  void check.work
    .run((_, progress) => {
      further = progress;
      return new Promise(() => {});
    })
    .catch(() => {});
  await pass(25);
  expect(check.getState().warning).toBe(true);
  further();
  expect(check.getState().warning).toBe(false);
  await pass(30);
  expect(go).toHaveBeenCalledExactlyOnceWith("/check");
});

test.each([
  ["a tap", true],
  ["the tab coming into view", false],
])(
  "S9.6 after a sleep past 30 minutes, %s finds the check erased",
  async (_, byFamily) => {
    const { check, tab, store, sleep, pass } = await clocked();
    sleep(31);
    check.noticed(byFamily);
    expect(check.getState()).toMatchObject({
      screen: "opening",
      answers: noAnswers,
    });
    expect(tab.read()).toBeNull();
    // The rest of the same tap reaches a button that is about to disappear.
    void check.choose("paid");
    void check.back();
    void check.discard();
    check.answer({ relationship: "self" });
    await pass(0);
    expect(check.getState().screen).toBe("opening");
    expect(store.all().checks).toEqual([]);
    expect(go).toHaveBeenCalledExactlyOnceWith("/check");
  },
);

test("S9.6 a phone that wakes up reads the clock within 10 seconds, without a tap", async () => {
  const { sleep, pass } = await clocked();
  sleep(31);
  await pass(0, 10);
  expect(go).toHaveBeenCalledExactlyOnceWith("/check");
});

test("S9.6 Keep going cannot save a check that is already too old", async () => {
  const { check, store, sleep, pass } = await clocked();
  await pass(25);
  sleep(5);
  check.keepGoing();
  await pass(0);
  expect(store.all().checks).toEqual([]);
});

test("S9.7 a clock moved back erases the check, and the reason is said", async () => {
  const { check, store, sleep, pass, next } = await clocked();
  sleep(-60);
  check.noticed(false);
  await pass(0);
  expect(store.all().checks).toEqual([]);
  expect((await next()).getState()).toMatchObject({
    screen: "ended",
    ended: "clock",
  });
});

test("S9.7 a reload after the clock moved back erases the check too", async () => {
  const { store, sleep, next } = await clocked();
  sleep(-1);
  await next();
  expect(store.all().checks).toEqual([]);
  expect(go).toHaveBeenCalledExactlyOnceWith("/check");
  expect((await next()).getState().ended).toBe("clock");
});

test("S9.8 before agreeing, and after saying no, no warning appears", async () => {
  const { check, pass } = await clocked();
  await check.decline();
  await pass(40);
  expect(check.getState()).toMatchObject({
    screen: "declined",
    warning: false,
  });
  check.begin();
  check.answer({ relationship: "self" });
  await pass(40);
  check.noticed(true);
  expect(check.getState()).toMatchObject({
    screen: "consent",
    warning: false,
    answers: { relationship: "self" },
  });
  expect(go).not.toHaveBeenCalled();
});

test("S9.6 a sleep in the middle of saving or opening is not use", async () => {
  const { check, tab, store, sleep, pass, next } = await clocked();
  const tapped = Date.now();
  const saved = check.choose("paid");
  sleep(40);
  await saved;
  await pass(0);
  expect(tab.read()).toBeNull();
  expect(store.all().checks).toEqual([]);

  vi.setSystemTime(tapped);
  tab.leave(null);
  check.begin();
  const page = await next();
  page.answer(complete);
  await page.agree();
  const opened = next();
  sleep(40);
  await opened;
  await pass(0);
  expect(store.all().checks).toEqual([]);
});

test("S9.7 when the note of the last use is gone, the check does not stay on the screen", async () => {
  const { check, tab, pass } = await clocked();
  tab.clear(); // such as clearing the browser's data
  await pass(0, 10);
  expect(check.getState()).toMatchObject({
    screen: "opening",
    answers: noAnswers,
  });
  expect(tab.leaving()).toEqual({ why: "clock", done: true });
});

test("S10.4 a page that was left does nothing when the browser wakes it", async () => {
  const { check, store, pass, next } = await clocked();
  check.close();
  const page = await next();
  await pass(24);
  page.noticed(true);
  await check.heard("discarded", 0);
  check.noticed(true);
  await pass(24);
  expect(store.all().checks).toHaveLength(1);
  expect(go).not.toHaveBeenCalled();
});

test("S10.1 S10.3 a new tab starts fresh, and erases what a closed tab left 30 minutes ago", async () => {
  const { store, sleep } = await clocked();
  const open = async () => {
    const tab = memoryTab();
    const now = () => Date.now();
    const page = createCheck(
      createVault(store, tab, now),
      browser(tab, { now }),
    );
    await page.start();
    await vi.advanceTimersByTimeAsync(0);
    return page.getState();
  };
  sleep(29, 59);
  expect(await open()).toMatchObject({ screen: "consent", answers: noAnswers });
  expect(store.all().checks).toHaveLength(1);
  sleep(0, 1);
  expect(await open()).toMatchObject({
    screen: "consent",
    answers: noAnswers,
    notice: null,
  });
  expect(store.all().checks).toEqual([]);
});

test("a failure to erase old checks does not stop a new one", async () => {
  const store = memoryStore();
  store.eraseOld = () => Promise.reject(new Error("busy"));
  const { check } = await openTab(store);
  expect(check.getState().screen).toBe("upload");
});

test("S7.6 changes on Consent after Back are kept after a reload, also a removed agreement", async () => {
  const { check, vault, next } = await openTab();
  await check.back();
  await check.back();
  check.answer({ relationship: "minor" });
  check.answer({ agreement: false });
  await vi.waitFor(async () =>
    expect(await vault.open()).toMatchObject({ answers: { agreement: false } }),
  );
  const page = await next("/check");
  const answers = {
    relationship: "minor",
    guardian: false,
    agreement: false,
    moment: "paid",
  };
  expect(page.getState()).toMatchObject({ screen: "consent", answers });
  await page.agree();
  expect(page.getState()).toMatchObject({
    screen: "consent",
    problem: { field: "guardian" },
  });
});

test("a change on Consent that cannot be saved is said, unless the family went on", async () => {
  const { check, vault, store } = await openTab();
  await check.back();
  await check.back();
  const { save } = vault;
  vault.save = () => Promise.reject(new Error("full"));
  check.answer({ relationship: "self" });
  await vi.waitFor(() =>
    expect(check.getState().problem).toEqual({ field: "failed" }),
  );
  check.answer({ relationship: "adult" });
  vault.save = save;
  await check.agree();
  expect(check.getState()).toMatchObject({ screen: "moment", problem: null });

  await check.back();
  await vanish(store);
  go.mockClear();
  check.answer({ relationship: "self" });
  await vi.waitFor(() => expect(go).toHaveBeenCalledExactlyOnceWith("/"));
});

test("S3.2 S8.6 after a failed discard, saying no erases that check first, or says that it could not", async () => {
  const { check, store, tab, next } = await openTab();
  const repair = breakErasing(store);
  await check.discard();
  const page = await next("/");
  page.begin();
  await page.decline();
  expect(page.getState()).toMatchObject({
    screen: "consent",
    problem: { field: "erase" },
  });
  repair();
  await page.decline();
  expect(page.getState().screen).toBe("declined");
  expect(store.all().checks).toEqual([]);
  expect(tab.leaving()).toBeNull();
});

test("S8.5 S12.4 a tab that hears of a discard late leaves a newer check alone, and does not say that everything went", async () => {
  const store = memoryStore();
  let time = 1000;
  const open = async () => {
    const tab = memoryTab();
    const vault = createVault(store, tab, () => time);
    const tellOthers = vi.fn();
    const mine = browser(tab, { now: () => time, tellOthers });
    const start = async () => {
      const check = createCheck(vault, mine);
      await check.start();
      return check;
    };
    const check = await start();
    check.answer(complete);
    await check.agree();
    return { check, tab, tellOthers, start };
  };
  const asleep = await open();
  const forgotten = await open(); // a third tab, which closed without its key
  forgotten.tab.clear();
  const told = time;
  time += 60_000;
  const newer = await open();

  // The first try fails, so the next page of that tab goes on with it.
  const { eraseOld } = store;
  store.eraseOld = () => Promise.reject(new Error("busy"));
  await asleep.check.heard("discarded", told);
  expect(asleep.tab.leaving()).toMatchObject({ done: false });
  expect(asleep.tab.read()).toBeNull();
  store.eraseOld = eraseOld;
  const page = await asleep.start();
  expect(page.getState().notice).toBe("checkErased");
  expect(asleep.tellOthers).not.toHaveBeenCalled();

  expect(store.all().checks.map(({ id }) => id)).toEqual([
    newer.tab.read()!.id,
  ]);
  await newer.check.choose("paid");
  expect(newer.check.getState().screen).toBe("upload");
});

/** Storage that does not answer until it is told to. */
const stall = () => {
  let answer = () => {};
  const waiting = new Promise<void>((done) => (answer = done));
  return { waiting, answer };
};

test("S6.7 storage that does not answer is said after 5 seconds, and a late save leaves nothing", async () => {
  vi.useFakeTimers({ now: 1000 });
  const store = memoryStore();
  const tab = memoryTab();
  const { add } = store;
  const { waiting, answer } = stall();
  store.add = (check) => waiting.then(() => add(check));
  const vault = createVault(store, tab, () => 1000);
  const wait = (time: number) => new Promise((done) => setTimeout(done, time));
  const check = answered(
    complete,
    vault,
    browser(tab, { wait, now: () => 1000 }),
  );
  const agreed = check.agree();
  await vi.advanceTimersByTimeAsync(4999);
  expect(check.getState().problem).toBeNull();
  await vi.advanceTimersByTimeAsync(1);
  await agreed;
  expect(check.getState()).toMatchObject({
    screen: "consent",
    answers: complete,
    problem: { field: "lock" },
  });
  answer();
  await vi.waitFor(() => expect(store.all().checks).toEqual([]));
  await vi.waitFor(() => expect(tab.read()).toBeNull());
  store.add = add;
  await check.agree();
  expect(check.getState().screen).toBe("moment");
  expect(store.all().checks).toHaveLength(1);
});

test("a later answer that is not saved within 5 seconds is said, and can be tried again", async () => {
  const { check, store, pass } = await clocked();
  const { update } = store;
  const { waiting, answer } = stall();
  store.update = (...all) => waiting.then(() => update(...all));
  const chosen = check.choose("paid");
  await pass(0, 5);
  await chosen;
  expect(check.getState()).toMatchObject({
    screen: "moment",
    problem: { field: "failed" },
  });
  answer();
  await check.choose("stay");
  expect(check.getState()).toMatchObject({ screen: "upload", problem: null });
});

test("a check that does not open within 10 seconds is given up, and the family is told", async () => {
  const { store, tab, pass, next } = await clocked();
  store.get = () => new Promise(() => {});
  const opened = next();
  await pass(0, 9);
  expect(tab.read()).not.toBeNull();
  await pass(0, 1);
  expect(tab.read()).not.toBeNull(); // erasing waits its turn
  await pass(0, 5);
  expect((await opened).getState()).toMatchObject({
    screen: "consent",
    answers: noAnswers,
    notice: "notErased",
  });
});

/** A phone whose storage takes a while to save, and that can still cancel it, like the browser's own. */
const slowly = (store: ReturnType<typeof memoryStore>, seconds: number) => {
  const { update } = store;
  store.update = async (id, changes, signal) => {
    signal?.throwIfAborted();
    await Promise.race([
      new Promise((done) => setTimeout(done, seconds * 1000)),
      new Promise((_, reject) =>
        signal?.addEventListener("abort", () => reject(signal.reason)),
      ),
    ]);
    return update(id, changes, signal);
  };
  return () => void (store.update = update);
};

test("S12.1 a save that was called failed does not come back after a reload", async () => {
  const { check, store, pass, next } = await clocked();
  const repair = slowly(store, 20);
  const chosen = check.choose("paid");
  await pass(0, 5);
  await chosen;
  expect(check.getState()).toMatchObject({
    screen: "moment",
    problem: { field: "failed" },
  });
  await pass(0, 30);
  repair();
  expect((await next()).getState()).toMatchObject({
    screen: "moment",
    answers: { moment: null },
  });
});

test("S12.1 a save that could not be cancelled any more is put back", async () => {
  const { check, store, pass, next } = await clocked();
  const { update } = store;
  const { waiting, answer } = stall();
  let written = 0;
  store.update = async (id, changes) => {
    await waiting;
    const found = await update(id, changes);
    written++;
    return found;
  };
  const chosen = check.choose("paid");
  await pass(0, 5);
  await chosen;
  answer();
  // The late one, and the one that puts back. Locking them takes real time.
  await vi.waitFor(() => expect(written).toBe(2));
  expect((await next()).getState()).toMatchObject({
    screen: "moment",
    answers: { moment: null },
  });
});

test("S12.1 putting back a late save keeps a newer one that was waiting", async () => {
  const { check, store, pass, next } = await clocked();
  const { update } = store;
  const { waiting, answer } = stall();
  let saves = 0;
  let written = 0;
  store.update = async (id, changes) => {
    if (++saves === 1) await waiting;
    const found = await update(id, changes);
    written++;
    return found;
  };
  const first = check.choose("paid");
  await pass(0, 5);
  await first;
  const second = check.choose("stay");
  answer();
  await second;
  // The late one, the newer one, and the one that puts back.
  await vi.waitFor(() => expect(written).toBe(3));
  expect((await next()).getState()).toMatchObject({
    screen: "upload",
    answers: { moment: "stay" },
  });
});

test("S15.7 when adding stops with an error, every file that was not added is named", async () => {
  const { check, opener, names } = await adding();
  opener.countPages = () => Promise.reject(new Error("broken"));
  await check.addFiles([
    madeUpPhoto("bad", "damaged"),
    madeUpPhoto("good"),
    madeUpPdf("bill", "1 pages"),
    madeUpPhoto("after"),
  ]);
  expect(names()).toEqual(["good"]);
  expect(check.getState().refused).toEqual([
    { reason: "open", names: ["bad"] },
    { reason: "failed", names: ["bill", "after"] },
  ]);
});

test("S12.2 a discard during a slow save erases everything, and is not called failed", async () => {
  const { check, store, tab, pass } = await clocked();
  slowly(store, 20);
  void check.choose("paid");
  await pass(0, 1);
  await check.discard();
  expect(store.all().checks).toEqual([]);
  expect(tab.leaving()).toEqual({ why: "discarded", done: true });
  await pass(0, 30);
  expect(store.all().checks).toEqual([]);
});

test("S12.2 a check that could not be cleaned up is not forgotten", async () => {
  const store = memoryStore();
  const vault = createVault(store, memoryTab(), () => 0);
  const { add, erase } = store;
  const controller = new AbortController();
  store.add = async (check) => {
    await add(check);
    controller.abort();
  };
  store.erase = () => Promise.reject(new Error("busy"));
  await expect(vault.begin({}, controller.signal)).rejects.toThrow();
  await expect(vault.erase()).rejects.toThrow("busy");
  store.erase = erase;
  await vault.erase();
  expect(store.all().checks).toEqual([]);
});

/** The place in the browser's history that a tab keeps, even if its key is lost. */
const trail = () => {
  let id: string | null = null;
  return {
    read: () => id,
    write: (next: string | null) => void (id = next),
  };
};

test.each([
  ["with pages", 2, "closed"],
  ["without pages", 0, "notOpened"],
] as const)(
  "S17.6 when the phone lost the key of a check %s, it is erased and the family is told",
  async (_, files, notice) => {
    const store = memoryStore();
    const tab = memoryTab();
    const mine = browser(tab, { trail: trail() });
    const vault = createVault(store, tab, () => 0);
    const check = answered(complete, vault, mine);
    await check.agree();
    for (let i = 0; i < files; i++)
      await vault.addFile(madeUpFile(), new Uint8Array(1));
    const other = createVault(store, memoryTab(), () => 0);
    await other.begin({}); // of another tab, which goes on

    tab.clear();
    const open = async () => {
      const page = createCheck(
        createVault(store, tab, () => 0),
        mine,
      );
      await page.start();
      return page.getState();
    };
    expect(await open()).toMatchObject({
      screen: "consent",
      answers: noAnswers,
      files: [],
      notice,
    });
    expect(store.all().checks).toHaveLength(1);
    expect(store.all()).toMatchObject({ files: [], pages: [], readings: [] });
    expect((await open()).notice).toBeNull();
  },
);

test("S17.4 added files come back after a reload, and stay after Back", async () => {
  const { check, vault, next } = await clocked();
  await check.choose("stay");
  for (const name of ["one", "two"])
    await vault.addFile(madeUpFile(name), new Uint8Array(1));
  const page = await next();
  const names = () => page.getState().files.map(({ name }) => name);
  expect(names()).toEqual(["one", "two"]);
  await page.back();
  expect(page.getState().screen).toBe("moment");
  await page.choose("stay");
  expect(names()).toEqual(["one", "two"]);
});

test("S17.2 a removed file leaves the screen only once it is erased", async () => {
  const { check, store, vault, next } = await clocked();
  await check.choose("stay");
  await vault.addFile(madeUpFile("one"), new Uint8Array(1));
  await vault.addFile(madeUpFile("two"), new Uint8Array(1));
  const page = await next();
  const [one] = page.getState().files;
  const { removeFile } = store;
  store.removeFile = () => Promise.reject(new Error("busy"));
  await page.removeFile(one!.place);
  expect(page.getState()).toMatchObject({
    files: [{ name: "one" }, { name: "two" }],
    problem: { field: "failed" },
  });
  store.removeFile = removeFile;
  await page.removeFile(one!.place);
  expect(page.getState()).toMatchObject({
    files: [{ name: "two" }],
    problem: null,
  });
  expect(store.all().pages).toHaveLength(1);
});

/** A check with "Add the bill" open. */
const adding = async (store = memoryStore()) => {
  const all = await clocked(store);
  await all.check.choose("stay");
  const names = () => all.check.getState().files.map(({ name }) => name);
  return { ...all, names };
};

test("S13.3 S13.4 added photos are saved, and no more can be added until that is done", async () => {
  const { check, names, next } = await adding();
  const first = check.addFiles([madeUpPhoto("one"), madeUpPhoto("two")]);
  expect(check.getState().adding).toBe(true);
  await check.addFiles([madeUpPhoto("too early")]);
  await first;
  expect(check.getState()).toMatchObject({ adding: false, refused: [] });
  await check.addFiles([madeUpPhoto("three")]);
  expect(names()).toEqual(["one", "two", "three"]);
  const page = await next();
  expect(page.getState().files).toEqual(check.getState().files);
});

test("S15.7 a refused file is named until the next try or removal", async () => {
  const { check, names } = await adding();
  const bad = madeUpPhoto("bad", "damaged");
  const refused = [{ reason: "open", names: ["bad"] }];
  await check.addFiles([bad, madeUpPhoto("good")]);
  expect(names()).toEqual(["good"]);
  expect(check.getState().refused).toEqual(refused);
  await check.removeFile(check.getState().files[0]!.place);
  expect(check.getState().refused).toEqual([]);
  await check.addFiles([bad]);
  await check.addFiles([madeUpPhoto("fine")]);
  expect(check.getState().refused).toEqual([]);
});

test("S13.4 when a page cannot be saved the family is told, and nothing of it appears later", async () => {
  const { check, store, names, pass } = await adding();
  await check.addFiles([madeUpPhoto("one")]);
  const { addFile } = store;
  let late: (() => Promise<unknown>) | undefined;
  store.addFile = (...all) =>
    new Promise((done) => {
      // A save that could not be cancelled any more.
      late = async () =>
        done(await addFile(...(all.slice(0, 3) as typeof all)));
    });
  const slow = check.addFiles([madeUpPhoto("two")]);
  await pass(0, 31);
  await slow;
  expect(check.getState()).toMatchObject({
    adding: false,
    refused: [{ reason: "failed", names: ["two"] }],
    problem: null,
  });
  await late!();
  await pass(0, 1);
  expect(names()).toEqual(["one"]);
  expect(store.all().pages).toHaveLength(1);
});

test("S8.7 discarding while pages are added leaves nothing behind", async () => {
  const { check, store } = await adding();
  const { addFile } = store;
  let discarded: Promise<unknown> | undefined;
  store.addFile = (...all) => {
    discarded ??= check.discard();
    return addFile(...all);
  };
  await check.addFiles([madeUpPhoto("one"), madeUpPhoto("two")]);
  await discarded;
  expect(store.all()).toEqual({
    checks: [],
    files: [],
    pages: [],
    readings: [],
  });
  expect(check.getState().files).toEqual([]);
});

test("S4.4 adding to a check that is gone says that it was erased", async () => {
  const { check, store } = await adding();
  await store.eraseAll();
  await check.addFiles([madeUpPhoto("one")]);
  expect(go).toHaveBeenCalledWith("/");
});

test("pages can be added only while there is a check", async () => {
  const check = answered({});
  await check.addFiles([madeUpPhoto("one")]);
  expect(check.getState()).toMatchObject({ files: [], adding: false });
});

test("S15.6 when the phone is full, the page is refused and the rest stays", async () => {
  const { check, store, names } = await adding();
  await check.addFiles([madeUpPhoto("one")]);
  const { addFile } = store;
  store.addFile = (...all) => {
    store.addFile = addFile;
    void all;
    return Promise.reject(new DOMException("", "QuotaExceededError"));
  };
  await check.addFiles([madeUpPhoto("large"), madeUpPhoto("small")]);
  expect(names()).toEqual(["one", "small"]);
  expect(check.getState()).toMatchObject({
    refused: [{ reason: "space", names: ["large"] }],
    problem: null,
  });
});

test("S17.8 when a part of the app is gone, a reload is offered and the pages stay", async () => {
  const { check, opener, names, next } = await adding();
  opener.countPages = () => Promise.reject(new Updated());
  await check.addFiles([madeUpPhoto("one"), madeUpPdf("two", "1 pages")]);
  expect(check.getState()).toMatchObject({
    adding: false,
    updated: true,
    problem: null,
  });
  check.reload();
  expect(go).toHaveBeenCalledWith("/check");
  expect((await next()).getState().files).toHaveLength(1);
  expect(names()).toEqual(["one"]);
});

test("S17.8 what opens PDFs is loaded once the family has agreed, and after a reload", async () => {
  const { check, opener, next } = await adding();
  expect(opener.prepare).toHaveBeenCalledTimes(1);
  await check.back();
  await next();
  expect(opener.prepare).toHaveBeenCalledTimes(2);
  const { opener: unused } = await clocked();
  unused.prepare.mockClear();
  const other = createCheck(
    vaultInMemory(),
    browser(undefined, { opener: unused }),
  );
  await other.start();
  other.answer(complete);
  expect(unused.prepare).not.toHaveBeenCalled();
});

test("S16.1 S16.2 S16.3 S16.4 a protected PDF is asked about, and its password is nowhere", async () => {
  const { check, store, names } = await adding();
  const seen: string[] = [];
  check.subscribe(() => seen.push(JSON.stringify(check.getState())));
  const locked = madeUpPdf("locked.pdf", "2 pages password abc123");
  const adds = check.addFiles([locked, madeUpPhoto("photo")]);
  const asked = (asking: object) =>
    vi.waitFor(() => expect(check.getState().asking).toEqual(asking));
  await asked({ name: "locked.pdf", wrong: false, trying: false });
  check.givePassword("nope123");
  expect(check.getState().asking).toMatchObject({ trying: true });
  check.givePassword("twice"); // while the first is still tried
  await asked({ name: "locked.pdf", wrong: true, trying: false });
  check.givePassword("abc123");
  await adds;
  expect(check.getState()).toMatchObject({ asking: null, adding: false });
  expect(names()).toEqual(["locked.pdf", "photo"]);
  const all = seen.join() + JSON.stringify(store.all());
  for (const password of ["abc123", "nope123"])
    expect(all).not.toContain(password);
});

test('S16.3 "Use another file" goes on without the protected PDF', async () => {
  const { check, names } = await adding();
  const locked = madeUpPdf("locked.pdf", "2 pages password abc");
  const adds = check.addFiles([locked, madeUpPhoto("photo")]);
  await vi.waitFor(() => expect(check.getState().asking).not.toBeNull());
  check.givePassword(null);
  expect(check.getState().asking).toBeNull();
  await adds;
  expect(names()).toEqual(["photo"]);
  expect(check.getState().refused).toEqual([]);
  check.givePassword("nobody asked");
  expect(check.getState().asking).toBeNull();
});

test("S16.1 S9.3 waiting for a password does not count as using the check", async () => {
  const { check, store, pass } = await adding();
  void check.addFiles([madeUpPdf("locked.pdf", "2 pages password abc")]);
  await vi.waitFor(() => expect(check.getState().asking).not.toBeNull());
  await pass(25, 1);
  expect(check.getState().warning).toBe(true);
  await pass(5);
  expect(check.getState()).toMatchObject({ asking: null, files: [] });
  expect(store.all().checks).toEqual([]);
});

test("S17.6 the family is also told when they come back after more than 30 minutes", async () => {
  vi.useFakeTimers({ now: Date.UTC(2026, 11, 28, 10) });
  const now = () => Date.now();
  const store = memoryStore();
  const tab = memoryTab();
  const mine = browser(tab, { trail: trail(), now });
  const vault = createVault(store, tab, now);
  const check = answered(complete, vault, mine);
  await check.agree();
  await vault.addFile(madeUpFile(), new Uint8Array(1));
  const old = createVault(store, memoryTab(), now);
  await old.begin({}); // of a closed tab

  tab.clear();
  vi.setSystemTime(Date.now() + 40 * 60_000);
  const page = createCheck(createVault(store, tab, now), mine);
  await page.start();
  expect(page.getState().notice).toBe("closed");
  await vi.waitFor(() =>
    expect(store.all()).toEqual({
      checks: [],
      files: [],
      pages: [],
      readings: [],
    }),
  );
});
