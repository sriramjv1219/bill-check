// The first reader with 4 threads, for S35.1 only. The app uses one thread. The reader sets these values itself when it
// starts, so here they cannot be changed any more.
import { env } from "onnxruntime-web";
import "../readers/paddle.worker";

const fixed = (name: "numThreads" | "wasmPaths", value: unknown) =>
  Object.defineProperty(env.wasm, name, { get: () => value, set: () => {} });

fixed("numThreads", 4);
// Each thread is a worker that starts from this file. It is ours, so the security policy allows it.
fixed("wasmPaths", {
  mjs: "/readers/threads/ort-wasm-simd-threaded.mjs",
  wasm: "/readers/",
});
