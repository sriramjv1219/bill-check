import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { countPages, NeedsPassword, openPdf, preparePdf } from "./pdf";
import { Updated } from "./updated";
import { pictureTooLarge } from "./pdf-messages";
import { CannotOpen } from "./picture";

// Stands in for pdf.js and its worker, to test what happens when they fail. The real ones are tested in the browser.

const pdfjs = vi.hoisted(() => {
  class PasswordException extends Error {}
  return {
    PasswordException,
    PDFWorker: { create: () => ({ destroy: () => {} }) },
    getDocument: vi.fn(),
    OPS: {},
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
  vi.stubGlobal("location", { origin: "http://localhost" });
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

/** A page with one word of real text, and a picture that is too large if asked. */
const pageWith = (tooLarge: boolean) => {
  const seen = () => {
    if (tooLarge)
      workers
        .at(-1)!
        .dispatchEvent(new MessageEvent("message", { data: pictureTooLarge }));
  };
  return {
    cleanup: vi.fn(),
    view: [0, 0, 595, 842],
    getViewport: ({ scale }: { scale: number }) => ({
      width: 595 * scale,
      height: 842 * scale,
      transform: [scale, 0, 0, -scale, 0, 842 * scale],
    }),
    async getOperatorList() {
      seen();
      return { fnArray: [], argsArray: [] };
    },
    getTextContent: async () => ({
      items: [
        {
          str: "Gauze",
          transform: [10, 0, 0, 10, 50, 700],
          width: 30,
          height: 10,
          fontName: "f",
          dir: "ltr",
        },
      ],
      styles: { f: { ascent: 0.8, descent: -0.2, fontFamily: "Arial" } },
    }),
    commonObjs: { get: () => null, has: () => false },
    render: vi.fn(() => {
      seen();
      return { promise: Promise.resolve() };
    }),
  };
};
const openWith = async (page: ReturnType<typeof pageWith>) => {
  opens(Promise.resolve({ numPages: 1, getPage: async () => page }));
  return openPdf(new Uint8Array(1), null, new AbortController().signal);
};
const canvas = { width: 0, height: 0, toBlob: vi.fn() };

test("S14.5 a page with a picture that is too large is never complete, and cannot be drawn", async () => {
  vi.stubGlobal("document", { createElement: () => ({ ...canvas }) });
  const page = pageWith(true);
  const pdf = await openWith(page);
  expect(await pdf.text(1)).toMatchObject({ real: false, tooLarge: true });
  await expect(pdf.draw(1)).rejects.toThrow(CannotOpen);
  expect(page.cleanup).toHaveBeenCalledTimes(2);
  pdf.close();
  pdf.close();
});

test("S20.3 a page is drawn large enough to be read, and the canvas is emptied", async () => {
  const drawn = new Blob(["a"]);
  const sizes: number[][] = [];
  const mine = {
    ...canvas,
    toBlob(done: (blob: Blob) => void) {
      sizes.push([mine.width, mine.height]);
      done(drawn);
    },
  };
  vi.stubGlobal("document", { createElement: () => mine });
  const pdf = await openWith(pageWith(false));
  expect(await pdf.draw(1)).toBe(drawn);
  expect(sizes).toEqual([[1696, 2400]]);
  expect([mine.width, mine.height]).toEqual([0, 0]);
  pdf.close();
});

test("S28.1 stopping ends a PDF that is open", async () => {
  opens(Promise.resolve({ ...pdf, getPage: async () => pageWith(false) }));
  const stop = new AbortController();
  await openPdf(new Uint8Array(1), null, stop.signal);
  stop.abort();
  expect(workers.at(-1)!.running).toBe(false);
});
