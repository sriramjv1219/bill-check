import { check, vault } from "../check/browser";
import { redraw } from "../check/picture";
import { Stopped } from "../check/work";

// Tools for the browser tests. Only the test build contains them (see next.config.ts).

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
