import { expect, test, vi } from "vitest";
import { noAnswers, type Answers, type Moment } from "./answers";
import { createCheck } from "./check";
import { memoryStore, memoryTab } from "./memory";
import { readSaved } from "./saved";
import { createVault, type Vault } from "./vault";

const vaultInMemory = () => createVault(memoryStore(), memoryTab(), () => 0);
const complete = { relationship: "adult", agreement: true } as const;

const go = vi.fn();
const browser = { go, now: () => 0 };

const answered = (
  answers: Partial<Answers>,
  vault: Vault = vaultInMemory(),
) => {
  const check = createCheck(vault, browser);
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
    version: 1,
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
      version: 1,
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

test("when the saved check is gone, the family starts again and is told why", async () => {
  const store = memoryStore();
  const vault = createVault(store, memoryTab(), () => 0);
  const check = answered(complete, vault);
  await check.agree();
  await store.erase(store.all().checks[0]!.id); // such as clearing the browser's data
  await check.choose("paid");
  expect(check.getState()).toEqual({
    screen: "consent",
    answers: noAnswers,
    problem: null,
    notice: "notOpened",
  });
  check.answer(complete);
  await check.agree();
  expect(check.getState()).toMatchObject({ screen: "moment", notice: null });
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
  const page = { name: "a.pdf", type: "", bytes: new Uint8Array([1]) };
  await vault.addPage(page);
  await check.back();
  check.answer({ relationship: "passed" });
  await check.agree();
  expect(readSaved(await vault.open())).toMatchObject({
    screen: "moment",
    answers: { relationship: "passed" },
  });
  expect(await vault.pages()).toEqual([page]);
});

test("S5.8 saying no after agreeing erases everything saved, and agreeing starts new", async () => {
  const store = memoryStore();
  const vault = createVault(store, memoryTab(), () => 0);
  const check = answered(complete, vault);
  await check.agree();
  await vault.addPage({ name: "a", type: "", bytes: new Uint8Array() });
  await check.back();
  await check.decline();
  expect(check.getState()).toMatchObject({
    screen: "declined",
    answers: noAnswers,
  });
  expect(store.all()).toEqual({ checks: [], pages: [] });

  check.begin();
  check.answer(complete);
  await check.agree();
  expect(check.getState().screen).toBe("moment");
});

test("S8.3 discarding erases the check and opens Start", async () => {
  const store = memoryStore();
  const vault = createVault(store, memoryTab(), () => 0);
  const check = answered(complete, vault);
  await check.agree();
  go.mockClear();
  await check.discard();
  expect(go).toHaveBeenCalledExactlyOnceWith("/");
  expect(store.all().checks).toEqual([]);
});

test("S8.6 a discard that fails does not open Start", async () => {
  const store = memoryStore();
  const check = answered(
    complete,
    createVault(store, memoryTab(), () => 0),
  );
  await check.agree();
  store.erase = () => Promise.reject(new Error("busy"));
  go.mockClear();
  await check.discard();
  expect(go).not.toHaveBeenCalled();
  expect(check.getState()).toMatchObject({
    screen: "consent",
    answers: noAnswers,
    problem: { field: "erase" },
  });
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
  const first = answered(complete, vault);
  await first.agree();
  await first.choose("paid");
  await prepare?.({ first, store, tab });
  time += minutes * 60_000;
  const second = createCheck(vault, { go, now: () => time });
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
    expect(check.getState()).toEqual({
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
  expect(erased.check.getState()).toMatchObject({
    screen: "ended",
    answers: noAnswers,
  });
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

test("a saved check that is damaged or gone is erased, and the family is told", async () => {
  for (const damage of [
    ({ store }: { store: ReturnType<typeof memoryStore> }) =>
      store.erase(store.all().checks[0]!.id),
    ({ store }: { store: ReturnType<typeof memoryStore> }) =>
      store.update(store.all().checks[0]!.id, { data: new ArrayBuffer(40) }),
  ]) {
    const { check, store, tab } = await reload(1, damage);
    expect(check.getState()).toEqual({
      screen: "consent",
      answers: noAnswers,
      problem: null,
      notice: "notOpened",
    });
    expect(store.all().checks).toEqual([]);
    expect(tab.read()).toBeNull();
  }
});

test("a page starts only once", async () => {
  const check = createCheck(vaultInMemory(), browser);
  await check.start();
  check.answer({ relationship: "self" });
  await check.start();
  expect(check.getState().answers.relationship).toBe("self");
});
