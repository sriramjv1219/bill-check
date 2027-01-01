import { afterEach, expect, test, vi } from "vitest";
import { Updated } from "@/lib/check/updated";

vi.mock("./make", () => ({ createMaker: () => "maker" }));

const answers = (status: number) =>
  vi.fn(async () => new Response(new Uint8Array(4), { status }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

test("S72.1 a font that is gone says that the app was updated", async () => {
  vi.stubGlobal("fetch", answers(404));
  const { loadMaker } = await import("./load");
  const updated = (await import("@/lib/check/updated")).Updated;
  await expect(loadMaker()).rejects.toBeInstanceOf(updated);
});

test("S72.4 any other failure can be tried again", async () => {
  vi.stubGlobal("fetch", answers(500));
  const { loadMaker } = await import("./load");
  await expect(loadMaker()).rejects.not.toBeInstanceOf(Updated);
  vi.stubGlobal("fetch", answers(200));
  await expect(loadMaker()).resolves.toBe("maker");
});
