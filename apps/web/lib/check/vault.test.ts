import { expect, test, vi } from "vitest";
import { madeUpFile, memoryStore, memoryTab } from "./memory";
import { createVault, Gone } from "./vault";

const answers = { relationship: "minor", note: "made-up answer" };
const page = {
  ...madeUpFile("made-up bill.pdf"),
  type: "application/pdf",
  small: new TextEncoder().encode("small made-up picture"),
};
const bytes = Uint8Array.from({ length: 2000 }, (_, i) => i % 256);

const setUp = () => {
  const store = memoryStore();
  const tab = memoryTab();
  const clock = { now: 1000 };
  return { store, tab, clock, vault: createVault(store, tab, () => clock.now) };
};

/** All that is stored, as text, with every saved byte read as a letter. */
const readable = (value: unknown) =>
  JSON.stringify(value, (_, part) =>
    part instanceof ArrayBuffer || part instanceof Uint8Array
      ? String.fromCharCode(...new Uint8Array(part as ArrayBuffer))
      : part,
  );

test("S6.2 S6.3 stored answers, pages and file names cannot be read", async () => {
  const { store, vault } = setUp();
  await vault.begin(answers);
  await vault.addFile(page, bytes);
  const { checks, files, pages } = store.all();
  expect([checks.length, files.length, pages.length]).toEqual([1, 1, 1]);
  const text = readable([checks, files, pages]);
  for (const secret of ["minor", "made-up", "relationship", "pdf", ' !\\"'])
    expect(text).not.toContain(secret);
  expect(Object.keys(checks[0]!).sort()).toEqual([
    "data",
    "id",
    "iv",
    "made",
    "seen",
  ]);
  for (const kept of [files[0]!, pages[0]!])
    expect(Object.keys(kept).sort()).toEqual(["check", "data", "iv", "place"]);
});

test("S6.4 answers and pages come back exactly, in order", async () => {
  const { vault } = setUp();
  const empty = { ...madeUpFile(""), type: "", small: null };
  const hindi = { ...page, name: "बिल 1.pdf", pages: 3, password: true };
  await vault.begin(answers);
  await vault.addFile(page, bytes);
  await vault.addFile(empty, new Uint8Array());
  await vault.addFile(hindi, bytes.slice(1));
  expect(await vault.open()).toEqual(answers);
  const files = await vault.files();
  expect(files).toEqual(
    [page, empty, hindi].map((file) => ({
      ...file,
      place: expect.any(Number),
    })),
  );
  const originals = [];
  for (const { place } of files) originals.push(await vault.original(place));
  expect(originals).toEqual([bytes, new Uint8Array(), bytes.slice(1)]);
  await vault.save({ ...answers, note: "changed" });
  expect(await vault.open()).toEqual({ ...answers, note: "changed" });
});

test("S6.5 another tab, or a wrong key, cannot open it", async () => {
  const { store, tab, vault } = setUp();
  await vault.begin(answers);
  const other = memoryTab();
  const elsewhere = createVault(store, other, () => 1000);
  expect(await elsewhere.open()).toBeNull();
  await expect(elsewhere.files()).rejects.toThrow(Gone);

  const { id, key } = tab.read()!;
  other.write({
    id,
    seen: 1000,
    key: key.replace(/^./, (c) => (c === "A" ? "B" : "A")),
  });
  await expect(elsewhere.open()).rejects.toThrow();
});

test("the same answers are never locked the same way twice", async () => {
  const { store, vault } = setUp();
  await vault.begin(answers);
  const first = store.all().checks[0]!;
  await vault.save(answers);
  const second = store.all().checks[0]!;
  expect(readable(second.iv)).not.toBe(readable(first.iv));
  expect(readable(second.data)).not.toBe(readable(first.data));
});

test.each<[string, (s: ReturnType<typeof setUp>) => void]>([
  ["the store refuses", ({ store }) => (store.add = () => Promise.reject())],
  ["the store forgets at once", ({ store }) => (store.add = async () => {})],
  [
    "the tab keeps nothing",
    ({ tab }) =>
      (tab.write = () => {
        throw new Error("refused");
      }),
  ],
])("S6.7 when %s, saving fails and leaves nothing", async (_, breakIt) => {
  const parts = setUp();
  breakIt(parts);
  await expect(parts.vault.begin(answers)).rejects.not.toBeInstanceOf(Gone);
  expect(parts.store.all()).toEqual({
    checks: [],
    files: [],
    pages: [],
    readings: [],
  });
  expect(parts.tab.read()).toBeNull();
});

test("a late write cannot bring back an erased check", async () => {
  const { store, tab, vault } = setUp();
  await vault.begin(answers);
  const note = tab.read()!;
  await vault.erase();
  expect(tab.read()).toBeNull();
  await expect(vault.save(answers)).rejects.toThrow(Gone);

  // Work that had already read the key before everything was erased.
  tab.write(note);
  await expect(vault.save(answers)).rejects.toThrow(Gone);
  await expect(vault.addFile(page, bytes)).rejects.toThrow(Gone);
  expect(store.all()).toEqual({
    checks: [],
    files: [],
    pages: [],
    readings: [],
  });
});

test("the key is forgotten even when erasing the rest fails", async () => {
  const { store, tab, vault } = setUp();
  await vault.begin(answers);
  store.erase = vi.fn(() => Promise.reject(new Error("busy")));
  await expect(vault.erase()).rejects.toThrow("busy");
  expect(tab.read()).toBeNull();
});

test("a second check in the same tab replaces the first", async () => {
  const { store, vault } = setUp();
  await vault.begin(answers);
  await vault.addFile(page, bytes);
  await vault.begin({ ...answers, note: "second" });
  expect(store.all().checks).toHaveLength(1);
  expect(store.all().pages).toEqual([]);
  expect(await vault.open()).toEqual({ ...answers, note: "second" });
});

test("S7.1 every save and every use moves the last-used time", async () => {
  const { store, clock, vault } = setUp();
  const saved = () => store.all().checks[0]!.seen;
  expect(vault.lastUsed()).toBeNull();
  await vault.begin(answers);
  expect([vault.lastUsed(), saved()]).toEqual([1000, 1000]);
  clock.now = 2000;
  vault.use();
  await vault.save(answers);
  expect([vault.lastUsed(), saved()]).toEqual([2000, 2000]);
  clock.now = 3000;
  vault.use();
  clock.now = 4000; // the saved check hears of it later, and the time stays right
  await vault.touch();
  expect([vault.lastUsed(), saved()]).toEqual([3000, 3000]);
  expect(await vault.open()).toEqual(answers);
});

test("S8.3 S8.5 erasing everything erases the checks of every tab", async () => {
  const { store, tab, vault } = setUp();
  const other = createVault(store, memoryTab(), () => 1000);
  await vault.begin(answers);
  await other.begin(answers);
  await other.addFile(page, bytes);
  await vault.eraseAll();
  expect(store.all()).toEqual({
    checks: [],
    files: [],
    pages: [],
    readings: [],
  });
  expect(tab.read()).toBeNull();
  await expect(other.save(answers)).rejects.toThrow(Gone);
});

test("a save that ends after the key was forgotten does not write the key again", async () => {
  const { tab, vault } = setUp();
  await vault.begin(answers);
  const saved = vault.save(answers);
  tab.clear();
  await saved;
  expect(tab.read()).toBeNull();
});

test("S10.3 what other tabs left is erased at 30:00, or when it is from the future", async () => {
  const { store, tab, vault, clock } = setUp();
  const minute = 60_000;
  clock.now = 100 * minute;
  await vault.begin(answers);
  const leave = async (seen: number) => {
    const closed = createVault(store, memoryTab(), () => seen);
    await closed.begin(answers);
    await closed.addFile(page, bytes);
  };
  await leave(100 * minute); // exactly 30 minutes old below
  await leave(100 * minute + 1000); // 29:59
  await leave(130 * minute + 1); // the clock was moved back since
  clock.now = 130 * minute;
  await vault.eraseOld();
  const { checks, pages } = store.all();
  // This tab's own check is just as old, but only its own note decides about it.
  expect(checks.map(({ seen }) => seen)).toEqual([
    100 * minute,
    100 * minute + 1000,
  ]);
  expect(checks[0]!.id).toBe(tab.read()!.id);
  expect(pages).toHaveLength(1);
});

test("a check that another tab uses at that very moment is not from the future", async () => {
  const { store, vault, clock } = setUp();
  const other = createVault(store, memoryTab(), () => clock.now);
  await other.begin(answers);
  const { eraseOld } = store;
  store.eraseOld = async (tooOld) => {
    clock.now += 20; // waiting for the storage
    other.use();
    await other.touch();
    await eraseOld(tooOld);
  };
  await vault.eraseOld();
  expect(store.all().checks).toHaveLength(1);
});

test("S17.2 removing a file erases that one, and leaves the others in order", async () => {
  const { store, vault } = setUp();
  await vault.begin(answers);
  for (const name of ["one", "two", "three"])
    await vault.addFile(madeUpFile(name), bytes);
  const [, two] = await vault.files();
  await vault.removeFile(two!.place);
  expect((await vault.files()).map(({ name }) => name)).toEqual([
    "one",
    "three",
  ]);
  expect(store.all().pages).toHaveLength(2);
  await expect(vault.original(two!.place)).rejects.toThrow(Gone);
  await vault.addFile(madeUpFile("four"), bytes);
  expect((await vault.files()).map(({ name }) => name)).toEqual([
    "one",
    "three",
    "four",
  ]);
});

test("S17.7 the list of files is read without opening any of them", async () => {
  const { store, vault } = setUp();
  await vault.begin(answers);
  await vault.addFile(page, bytes);
  const original = vi.spyOn(store, "original");
  await vault.files();
  expect(original).not.toHaveBeenCalled();
});

test("S17.5 a file of another check cannot be opened by its place", async () => {
  const { store, vault } = setUp();
  const other = createVault(store, memoryTab(), () => 1000);
  await vault.begin(answers);
  await other.begin(answers);
  const place = await other.addFile(page, bytes);
  await expect(vault.original(place)).rejects.toThrow(Gone);
});
