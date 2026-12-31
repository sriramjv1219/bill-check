import { items } from "@bill-check/core/items";
import { madeUpPhone } from "../readers/made-up-phone";
import { createCheck } from "./check";
import { madeUpOpener, memoryStore, memoryTab } from "./memory";
import { createVault } from "./vault";

// A whole check on a made-up phone, for the tests of what a family sees from "Read my bill" on.

/** A check on the upload screen, with these files, on a made-up phone. */
export async function readingCheck(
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
