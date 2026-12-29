// The phone tests (S35.1) try the first reader with 4 threads. Each thread starts from this file of the package. Only
// builds with the phone tests publish it. copy-readers.mjs runs before this and removes an old copy.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { hasPhoneTests } from "../lib/phone-tests/enabled.mts";

if (hasPhoneTests(process.env)) {
  const name = "ort-wasm-simd-threaded.mjs";
  const require = createRequire(import.meta.url);
  const from = join(dirname(require.resolve("onnxruntime-web")), name);
  const to = fileURLToPath(
    new URL("../public/readers/threads", import.meta.url),
  );
  mkdirSync(to, { recursive: true });
  copyFileSync(from, join(to, name));
}
