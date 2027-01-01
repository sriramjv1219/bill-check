import { expect, test, vi } from "vitest";
import { loadPageRules } from "./load-items";
import { Updated } from "./updated";

vi.mock("@bill-check/core/pages", () => {
  throw new Error("the file is gone");
});

test("F4: page rules that a new version took away ask for a reload", async () => {
  vi.stubGlobal("fetch", async () => new Response());
  await expect(loadPageRules()).rejects.toBeInstanceOf(Updated);
  vi.unstubAllGlobals();
});
