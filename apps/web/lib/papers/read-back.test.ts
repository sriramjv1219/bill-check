import { expect, test } from "vitest";
import { billBytes } from "../test-tools/bills";
import { holds, readBack } from "./read-back";

test("reads the text of every page of a PDF", async () => {
  const pages = await readBack(billBytes("bill-001.pdf"));
  expect(await readBack(Buffer.from(billBytes("bill-001.pdf")))).toEqual(pages);
  expect(pages.length).toBe(7);
  expect(holds(pages, "Page 1")).toBe(true);
  expect(holds(pages, "words that are on no bill")).toBe(false);
});
