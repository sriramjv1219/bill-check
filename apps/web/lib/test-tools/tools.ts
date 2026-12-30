import { check, vault } from "../check/browser";
import { redraw } from "../check/picture";
import { Stopped } from "../check/work";
import { browserPhone } from "../readers/browser-phone";
import { getTools } from "../readers/download";
import type { Seen } from "../readers/messages";
import { startReader, type Reader, type ReaderName } from "../readers/readers";
import "./forced";
import { scorePhoto } from "./photo-test";

// Tools for the browser tests. Only the test build contains them (see next.config.ts).

const running: Partial<Record<ReaderName, Reader>> = {};

const testTools = {
  /** The locked storage of this tab's check. */
  vault,
  check,
  /** Makes a picture ready to be sent (S13.6). */
  redraw,

  /**
   * Stands in for reading, which comes in F2: a worker that never ends, and a request to our own site. The
   * result is what the family's screen would have received.
   */
  startWork(address: string) {
    const result = check.work.run(async (signal) => {
      const worker = new Worker(new URL("./idle.worker.ts", import.meta.url), {
        type: "module",
      });
      signal.addEventListener("abort", () => worker.terminate());
      return (await fetch(address, { signal })).text();
    });
    return result.catch((error) =>
      error instanceof Stopped ? "stopped" : String(error),
    );
  },

  /** Cuts strips out of a photo as the app does, reads them with the first reader, and gives the words (S49.7). */
  async readCutOut(
    address: string,
    pose: Seen["pose"],
    parts: { top: number; bottom: number }[],
    width: number,
  ): Promise<{ bytes: number; words: string[] }> {
    const picture = await (await fetch(address)).blob();
    const jpeg = await browserPhone.cutOut(picture, pose, parts, width);
    const { paddle } = await testTools.readPhoto(
      new Blob([jpeg], { type: "image/jpeg" }),
      ["paddle"],
    );
    return {
      bytes: jpeg.length,
      words: (paddle as Seen).words.map(({ text }) => text),
    };
  },

  /** Reads a picture with one of the real readers, or with both, and says how long each took. */
  async readPhoto(photo: string | Blob, names: ReaderName[], restart = false) {
    const picture =
      typeof photo === "string" ? await (await fetch(photo)).blob() : photo;
    const found: Record<string, unknown> = {};
    let pose: Seen["pose"] | undefined;
    for (const name of names) {
      if (restart || !running[name]) {
        running[name]?.stop();
        const files = await getTools(() => {}, new AbortController().signal);
        const { reader, ready } = startReader(
          name,
          files,
          // As the app does it.
          name === "paddle" ? browserPhone.threads() : 1,
        );
        await ready;
        running[name] = reader;
      }
      const start = performance.now();
      const seen = await running[name]!.read(picture, pose);
      ({ pose } = seen);
      found[name] = seen;
      found[`${name}Ms`] = performance.now() - start;
    }
    return found;
  },

  /** Compares what the readers saw with the answers of the printed test pages (S35.8). */
  scorePhoto,

  /** Starts the WebAssembly worker and returns what it could and could not do. */
  runWasmWorker: (outside: string) =>
    new Promise((resolve, reject) => {
      const worker = new Worker(new URL("./wasm.worker.ts", import.meta.url), {
        type: "module",
      });
      worker.onmessage = ({ data }) => {
        worker.terminate();
        resolve(data);
      };
      worker.onerror = (event) =>
        reject(new Error(event.message || "the worker did not start"));
      worker.postMessage({ outside });
    }),
};

export type TestTools = typeof testTools;

declare global {
  interface Window {
    testTools?: TestTools;
  }
}

window.testTools = testTools;
