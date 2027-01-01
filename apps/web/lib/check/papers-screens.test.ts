import { items } from "@bill-check/core/items";
import { expect, test, vi } from "vitest";
import { readingCheck, wholePhoto } from "./made-up-check";

const checkable = vi.hoisted(() => ({ value: true }));
vi.mock("@bill-check/core", async (original) => {
  const core = await original<typeof import("@bill-check/core")>();
  return {
    ...core,
    canCheck: (...pages: Parameters<typeof core.canCheck>) =>
      checkable.value && core.canCheck(...pages),
  };
});

// F6: what is saved from the screens of the papers.

async function onTheResult() {
  const opened = await readingCheck([wholePhoto("sheet1.jpg")]);
  await opened.check.read();
  expect(opened.state().screen).toBe("first_look");
  return opened;
}

const downloaded = (opened: Awaited<ReturnType<typeof onTheResult>>) =>
  opened.state().reading!.bill.downloaded;

test("S74.1 a download that ends after '← Back' still counts", async () => {
  const opened = await onTheResult();
  await opened.check.openPaper("papers");
  await opened.check.leavePapers();
  await opened.check.noteDownload();
  expect(downloaded(opened)).toBe(true);
});

test("S71.2 a save that failed is said, and the message goes once one works", async () => {
  const opened = await onTheResult();
  await opened.check.openPaper("query");
  const { update } = opened.store;
  opened.store.update = () => Promise.reject(new Error("full"));
  const own = { text: "My own words.", basis: "" };
  await opened.check.saveLetter("query", own);
  expect(opened.state().problem).toEqual({ field: "failed" });
  opened.store.update = update;
  await opened.check.saveLetter("query", own);
  expect(opened.state().problem).toBeNull();
});

test("S74.3 'Go to my papers' on another page goes to the check", async () => {
  const opened = await onTheResult();
  opened.where.path = "/";
  await opened.check.goToPapers();
  expect(opened.state().screen).toBe("papers");
  expect(opened.where.gone).toEqual(["/check"]);
  opened.where.path = "/check";
  await opened.check.goToPapers();
  expect(opened.where.gone).toEqual(["/check"]);
});

test("S75.3 '← Back' after the item list failed to load asks for it again", async () => {
  let fails = false;
  let loads = 0;
  const opened = await readingCheck(
    [wholePhoto("sheet1.jpg")],
    {},
    async () => {
      loads++;
      if (fails) throw new Error("no signal");
      return items;
    },
  );
  await opened.check.read();
  await opened.check.openPaper("papers");
  opened.check.close();
  fails = true;
  const again = opened.openTab();
  await again.check.start();
  await vi.waitFor(() =>
    expect(again.state().problem).toEqual({ field: "failed" }),
  );
  fails = false;
  const before = loads;
  await again.check.leavePapers();
  expect(loads).toBeGreaterThan(before);
  expect(again.state().items).not.toBeNull();
});

test("S70.2 '← Back' from the request for a bill that cannot be checked is the first look", async () => {
  const opened = await onTheResult();
  checkable.value = false;
  await opened.check.openPaper("item");
  expect(opened.check.hasPapers()).toBe(false);
  await opened.check.leaveLetter();
  expect(opened.state().screen).toBe("first_look");
  checkable.value = true;
});
