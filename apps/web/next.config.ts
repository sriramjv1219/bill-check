import type { NextConfig } from "next";
import { hasPhoneTests, isPreview } from "./lib/phone-tests/enabled.mts";
import { securityHeaders } from "./lib/security-policy.mts";

// The test build adds the tools in lib/test-tools. It has its own folder and is never published.
const testBuild = process.env.BILL_CHECK_TEST_BUILD === "1";
// A private preview and the test build also have a page for the tests on a real phone. The live site never has it.
const phoneTests = hasPhoneTests(process.env);
// F7 Q4: assumed. A copy is offered only where the server has somewhere to save it, see app/api/v1/server.ts.
const saving = testBuild || process.env.NODE_ENV === "development";

// Next.js asks again for a file in public/ on every visit. The address of these changes with their contents.
const readerFiles = {
  source: "/readers/:path*",
  headers: [
    { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
  ],
};

const nextConfig: NextConfig = {
  distDir: testBuild ? ".next-test" : ".next",
  env: {
    TEST_TOOLS: testBuild ? "on" : "off",
    PHONE_TESTS: phoneTests ? "on" : "off",
    PRIVATE_PREVIEW: isPreview(process.env) ? "on" : "off",
    SAVING: saving ? "on" : "off",
  },
  // page.phone-test.tsx is a page only where the phone tests are.
  pageExtensions: [...(phoneTests ? ["phone-test.tsx"] : []), "tsx", "ts"],
  // Where a host such as Vercel builds through its own adapter, ours goes in front of it.
  ...(process.env.NEXT_ADAPTER_PATH && {
    adapterPath: require.resolve("./scripts/security-adapter.mjs"),
  }),
  transpilePackages: ["@bill-check/core", "@bill-check/server"],
  // The database of local development and tests. It loads its own files, so it is not bundled.
  serverExternalPackages: ["@electric-sql/pglite"],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    // The full version can also use the graphics card. It is twice as large, and we only use the processor.
    resolveAlias: { "onnxruntime-web": "onnxruntime-web/wasm" },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
      "*.min.js": {
        condition: { path: "**/jspdf/dist/jspdf.es.min.js" },
        loaders: ["./scripts/strip-jspdf.cjs"],
        as: "*.js",
      },
    },
  },
  // Not in development: its tools need inline scripts and eval. The policy is tested on the built site.
  headers: async () =>
    process.env.NODE_ENV === "production"
      ? [...securityHeaders, readerFiles]
      : [],
};

export default nextConfig;
