import { expect, test, vi } from "vitest";
import { noAnswers, type Answers, type Moment } from "./answers";
import { createCheck } from "./check";
import { memoryStore, memoryTab } from "./memory";
import { readSaved } from "./saved";
import { createVault, type Vault } from "./vault";

const vaultInMemory = () => createVault(memoryStore(), memoryTab(), () => 0);
const complete = { relationship: "adult", agreement: true } as const;

const answered = (
  answers: Partial<Answers>,
  vault: Vault = vaultInMemory(),
) => {
  const check = createCheck(vault);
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
  const check = createCheck(vaultInMemory());
  check.agree();
  check.answer({ agreement: true });
  expect(check.getState().problem).toEqual({ field: "relationship" });
  check.answer({ relationship: "self" });
  expect(check.getState().problem).toBeNull();
});

test("the screen hears about each change until it stops listening", () => {
  const check = createCheck(vaultInMemory());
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
