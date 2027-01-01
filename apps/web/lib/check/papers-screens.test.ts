import { expect, test } from "vitest";
import { readingCheck, wholePhoto } from "./made-up-check";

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
