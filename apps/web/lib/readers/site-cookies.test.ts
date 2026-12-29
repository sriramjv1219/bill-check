import { afterEach, expect, test, vi } from "vitest";
import { isPreview } from "../phone-tests/enabled.mts";

// A private preview behind Vercel's sign-in, and the live site.

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

/** How our site is asked for a reading file, for a copy that is still in the browser, and for AI. */
async function askedWith(preview: string) {
  vi.stubEnv("PRIVATE_PREVIEW", preview);
  const asked: RequestInit[] = [];
  vi.stubGlobal("fetch", async (_: string, how: RequestInit) => {
    asked.push(how);
    return new Response("", { status: 404 });
  });
  const { files, folder } = await import("./files");
  // The browser has every file, so its ordinary cache is asked too.
  vi.stubGlobal("caches", {
    open: async () => ({
      match: async (name: string) =>
        files.some((file) => name === folder + file.name)
          ? new Response("")
          : undefined,
    }),
  });
  const { getTools, haveTools } = await import("./download");
  const { browserPhone } = await import("./browser-phone");
  const { signal } = new AbortController();
  await haveTools();
  await getTools(() => {}, signal).catch(() => {});
  await browserPhone.send("sessions", {}, null, signal);
  const ways = asked.filter(({ credentials }) => credentials);
  expect(ways.some(({ cache }) => cache === "only-if-cached")).toBe(true);
  expect(ways.some(({ cache }) => cache === "default")).toBe(true);
  expect(ways.some(({ method }) => method === "POST")).toBe(true);
  return [...new Set(ways.map(({ credentials }) => credentials))];
}

test("S25.7 S35 the live site is asked without cookies, a private preview with those of our own site", async () => {
  expect(await askedWith("off")).toEqual(["omit"]);
  vi.resetModules();
  expect(await askedWith("on")).toEqual(["same-origin"]);
});

test("S35 only Vercel's preview counts as one, not the live site or the test build", () => {
  expect(isPreview({ VERCEL_ENV: "preview" })).toBe(true);
  expect(isPreview({ VERCEL_ENV: "production" })).toBe(false);
  expect(isPreview({ BILL_CHECK_TEST_BUILD: "1" })).toBe(false);
  expect(isPreview({})).toBe(false);
});
