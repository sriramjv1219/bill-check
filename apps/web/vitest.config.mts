import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: {
    include: ["{app,components,lib,scripts}/**/*.test.{ts,tsx}"],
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
