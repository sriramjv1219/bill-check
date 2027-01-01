import { items } from "@bill-check/core/items";
import { madeUpPhone, pageWithRows } from "../readers/made-up-phone";
import { createCheck } from "./check";
import { madeUpOpener, memoryStore, memoryTab } from "./memory";
import { createVault } from "./vault";

// A whole check on a made-up phone, for the tests of what a family sees from "Read my bill" on.

// The rows go on from file to file, so that no page seems to be missing between them. "better.jpg" replaces "b.jpg".
const ownRows = { "b.jpg": 4, "better.jpg": 4, "c.jpg": 7 };

/** What a reader sees on the picture of this name. */
export const rowsOf = (picture: string) => {
  const from =
    Object.entries(ownRows).find(([name]) => picture.includes(name))?.[1] ?? 1;
  return pageWithRows(from, from + 2);
};

/** A check on the upload screen, with these files, on a made-up phone. */
export async function readingCheck(
  files: Parameters<ReturnType<typeof createCheck>["addFiles"]>[0],
  plan: Parameters<typeof madeUpPhone>[0] = {},
  loadItems = async () => items,
  /** F7: left out, the setting decides. */
  countsOn?: boolean,
) {
  const store = memoryStore();
  const tab = memoryTab();
  // F4 S57: two made-up files with the same rows are one page twice, so each file has rows of its own.
  const made = madeUpPhone({
    sees: (_, picture) => rowsOf(picture),
    text: (_, page) => ({
      real: true,
      ...pageWithRows(3 * page - 2, 3 * page),
    }),
    ...plan,
  });
  /** The clock of the check. It stands still unless a test moves it. */
  const clock = { time: 0 };
  const now = () => clock.time;
  /** The page that the family is on, and the pages that the check sent them to. */
  const where = { path: "/check", gone: [] as string[] };
  const openTab = () => {
    const check = createCheck(createVault(store, tab, now), {
      tab,
      phone: made.phone,
      opener: madeUpOpener,
      loadItems,
      go: (path) => void where.gone.push(path),
      path: () => where.path,
      now,
      wait: () => new Promise(() => {}),
      trail: { read: () => null, write: () => {} },
      tellOthers: () => {},
      countsOn,
    });
    return { check, state: () => check.getState() };
  };
  const { check, state } = openTab();
  void check.start();
  check.answer({ relationship: "adult", agreement: true });
  await check.agree();
  await check.choose("discharge");
  await check.addFiles(files);
  return { ...made, check, state, store, tab, clock, openTab, where };
}
/** A photo whose picture has an end, so that it does not count as cut off. */
export const wholePhoto = (name: string) =>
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
export const aiIsOff = () => ({
  code: "BUSY" as const,
  retryAfterSeconds: 3600,
});
export const noText = () => ({ words: [], shape: 0.7 });
export const openAgain = async ({
  openTab,
}: Awaited<ReturnType<typeof readingCheck>>) => {
  const next = openTab();
  await next.check.start();
  return next;
};
