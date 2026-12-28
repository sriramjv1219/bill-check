import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { countPages, NeedsPassword, preparePdf, Updated } from "./pdf";
import { CannotOpen } from "./picture";

// Stands in for pdf.js and its worker, to test what happens when they fail. The real ones are tested in the browser.

const pdfjs = vi.hoisted(() => {
  class PasswordException extends Error {}
  return {
    PasswordException,
    PDFWorker: { create: () => ({ destroy: () => {} }) },
    getDocument: vi.fn(),
  };
});
vi.mock("pdfjs-dist/legacy/build/pdf.mjs", () => pdfjs);

let workers: MadeUpWorker[] = [];
/** What the next worker says when it starts. */
let says: "message" | "error" | null;
class MadeUpWorker extends EventTarget {
  running = true;
  constructor() {
    super();
    workers.push(this);
    const event = says;
    if (event) queueMicrotask(() => this.dispatchEvent(new Event(event)));
  }
  terminate() {
    this.running = false;
  }
}

const site = vi.fn();
beforeEach(() => {
  vi.useFakeTimers();
  workers = [];
  says = "message";
  site.mockResolvedValue({ ok: true });
  vi.stubGlobal("Worker", MadeUpWorker);
  vi.stubGlobal("fetch", site);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  // Whatever happened, no worker goes on.
  expect(workers.map(({ running }) => running)).not.toContain(true);
});

const opens = (promise: Promise<unknown>) =>
  pdfjs.getDocument.mockReturnValue({ promise });
const pdf = { numPages: 3, getPage: async () => ({}) };
const never = new Promise<never>(() => {});
const count = (password: string | null = null, signal?: AbortSignal) =>
  countPages(
    new Uint8Array(1),
    password,
    signal ?? new AbortController().signal,
  );

test("S14.1 S14.3 the pages are counted, without forms", async () => {
  opens(Promise.resolve(pdf));
  expect(await count()).toBe(3);
  expect(pdfjs.getDocument).toHaveBeenCalledWith(
    expect.objectContaining({ enableXfa: false }),
  );
});

test("S14.4 a damaged PDF, or one with a damaged first page, cannot be opened", async () => {
  opens(Promise.reject(new Error("damaged")));
  await expect(count()).rejects.toThrow(CannotOpen);
  opens(
    Promise.resolve({ ...pdf, getPage: () => Promise.reject(new Error()) }),
  );
  await expect(count()).rejects.toThrow(CannotOpen);
});

test("S14.4 a PDF that takes 15 seconds is given up, and not before", async () => {
  opens(never);
  const failed = vi.fn();
  count().catch(failed);
  await vi.advanceTimersByTimeAsync(14_999);
  expect(failed).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(failed.mock.calls[0]![0]).toBeInstanceOf(CannotOpen);
});

test("S14.4 a PDF that breaks the worker cannot be opened", async () => {
  opens(never);
  const result = count();
  result.catch(() => {});
  await vi.advanceTimersByTimeAsync(0);
  workers[0]!.dispatchEvent(new Event("error"));
  await expect(result).rejects.toThrow(CannotOpen);
});

test("S16.1 S16.4 a protected PDF asks for a password, and the error does not repeat it", async () => {
  opens(Promise.reject(new pdfjs.PasswordException("made-up")));
  const error = await count("made-up").catch((error) => error);
  expect(error).toBeInstanceOf(NeedsPassword);
  expect(String(error.stack) + JSON.stringify(error)).not.toContain("made-up");
});

test("S8.7 when the family leaves, the worker ends", async () => {
  const leaving = new AbortController();
  opens(never);
  const result = count(null, leaving.signal);
  result.catch(() => {});
  await vi.advanceTimersByTimeAsync(0);
  leaving.abort(new Error("left"));
  await expect(result).rejects.toThrow("left");

  says = null; // and also while it is still starting
  const starting = new AbortController();
  const second = count(null, starting.signal);
  starting.abort(new Error("left"));
  await expect(second).rejects.toThrow("left");
});

test("S17.8 a part of the app that is gone is told apart from no signal", async () => {
  says = "error";
  await expect(count()).rejects.toThrow(Updated);
  site.mockRejectedValue(new TypeError("no signal"));
  await expect(count()).rejects.not.toBeInstanceOf(Updated);
  site.mockResolvedValue({ ok: false });
  await expect(count()).rejects.not.toBeInstanceOf(Updated);
});

test("S17.8 a slow network is not called an update", async () => {
  says = null;
  const failed = vi.fn();
  count().catch(failed);
  await vi.advanceTimersByTimeAsync(119_999);
  expect(failed).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(failed).toHaveBeenCalledTimes(1);
  expect(failed.mock.calls[0]![0]).not.toBeInstanceOf(Updated);
});

test("what a PDF needs is loaded ahead, and a failure waits until it is needed", async () => {
  await preparePdf();
  says = "error";
  await preparePdf();
  expect(workers).toHaveLength(2);
});
