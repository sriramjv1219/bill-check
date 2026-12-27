import { vault } from "../check/browser";

// Tools for the browser tests. Only the test build contains them (see next.config.ts).

const testTools = {
  /** The locked storage of this tab's check. F1 has no screen that adds pages. */
  vault,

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
