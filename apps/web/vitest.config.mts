import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: {
    include: ["{app,components,lib,scripts}/**/*.test.{ts,tsx}"],
    // Test files run side by side with coverage on, which makes the photo tests many times slower than alone. These
    // limits only stop a test that hangs. They say nothing about speed on a phone.
    // With a worker for every core, the slowest tests of the looks took 3 times as long as alone and ran into the
    // limit below, once F6 had added its test files.
    maxWorkers: "50%",
    testTimeout: 30_000,
    hookTimeout: 300_000,
    coverage: {
      enabled: true,
      include: ["{app,components,lib,scripts}/**/*.{ts,mts,tsx,mjs}"],
      // Test tools are test code. They run only in the browser tests.
      exclude: [
        "lib/test-tools/**",
        "{app,components,lib}/phone-test*/**",
        "**/*.test.{ts,tsx}",
      ],
      reporter: ["text"],
      thresholds: { lines: 80 },
    },
  },
});
